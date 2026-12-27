/**
 * Delivers the outbox: one item at a time, oldest first, each saved by the server exactly once.
 * Three things make that hold:
 * - an item is on disk as `sending` before its request leaves, so a crash can't forget it was sent;
 * - every attempt carries the item's key, and the server saves a key once;
 * - an item that may have been saved stays locked until the server says yes or no.
 */
import { getErrorMessage } from '@/lib/submitGuard';

import { isDue, retryAt } from './outboxState';
import { type SendFailure, classifySendError, classifyUploadError, gotNoAnswer } from './sendError';
import {
  type CreateRequest,
  type OutboxItem,
  type OutboxPhoto,
  type RefusalCode,
  type SaveOutcome,
} from './types';

export type FlushTrigger = 'online' | 'open' | 'background' | 'manual';

export type SenderDeps = {
  now: () => number;
  isOffline: () => Promise<boolean>;
  /** Resolves once the server has it. The item's request already carries its key and photo. */
  send: (item: OutboxItem, signal: AbortSignal) => Promise<void>;
  /** Resolves to the photo's storage key; throws `PhotoMissingError` when our copy is gone. */
  uploadPhoto: (photo: OutboxPhoto, signal: AbortSignal) => Promise<string>;
  /** The current list, and writing it down. Only ever called one after the other. */
  load: () => Promise<OutboxItem[]>;
  save: (items: OutboxItem[]) => Promise<void>;
};

type Attempt =
  | { kind: 'saved' | 'gone' | Exclude<SendFailure['kind'], 'refused'>; noAnswer?: boolean }
  | { kind: 'refused'; code: RefusalCode; kept: boolean; message: string; noAnswer?: boolean };

// Without a limit, one request that never ends would hold up every item after it
const SEND_LIMIT_MS = 30_000;
const UPLOAD_LIMIT_MS = 120_000;

/** With no answer at all to this many items in a row, the connection is dead, not the items. */
const MAX_UNANSWERED = 2;

/** Runs what it is given one after the other, whatever became of the one before. */
const createQueue = () => {
  let last: Promise<unknown> = Promise.resolve();
  return <T>(run: () => Promise<T>): Promise<T> => {
    const result = last.then(run);
    last = result.catch(() => undefined);
    return result;
  };
};

/** Gives up on `run` after `ms` or when `outer` is aborted, even if it ignores its signal. */
const withLimit = <T>(
  ms: number,
  outer: AbortSignal | undefined,
  run: (signal: AbortSignal) => Promise<T>,
) =>
  new Promise<T>((resolve, reject) => {
    const controller = new AbortController();
    const giveUp = () => reject(new Error('No answer in time'));
    if (outer?.aborted) {
      giveUp();
      return;
    }
    const cleanUp = () => {
      clearTimeout(timer);
      outer?.removeEventListener('abort', stop);
    };
    const stop = () => {
      cleanUp();
      controller.abort();
      giveUp();
    };
    const timer = setTimeout(stop, ms);
    outer?.addEventListener('abort', stop);
    void run(controller.signal).then(resolve, reject).finally(cleanUp);
  });

/** The item as sent: its key makes a repeat harmless. */
const outgoing = (item: OutboxItem): OutboxItem => ({
  ...item,
  request: {
    ...item.request,
    input: {
      ...item.request.input,
      clientKey: item.key,
      ...(item.photo ? { fileKey: item.photo.fileKey } : {}),
    },
  } as CreateRequest,
});

export const createSender = (deps: SenderDeps) => {
  const inTurn = createQueue();
  const oneAtATime = createQueue();
  /** Being edited: not sent until released. */
  const held = new Set<string>();
  /** Being sent, or waiting for its first attempt with the form open: nobody else may take it. */
  const busy = new Set<string>();

  /** The one way to change the list: always from its current state, so no change is lost. */
  const change = (update: (items: OutboxItem[]) => OutboxItem[]) =>
    inTurn(async () => {
      const items = await deps.load();
      const next = update(items);
      if (next !== items) {
        await deps.save(next);
      }
    });

  /** Changes one item, or removes it (null). Undefined when it isn't in the list any more. */
  const edit = async (key: string, update: (item: OutboxItem) => OutboxItem | null) => {
    let edited: { before: OutboxItem; after: OutboxItem | null } | undefined;
    await change((items) => {
      const before = items.find((item) => key === item.key);
      if (!before) {
        return items;
      }
      const after = update(before);
      edited = { before, after };
      return after
        ? items.map((item) => (item === before ? after : item))
        : items.filter((item) => item !== before);
    });
    return edited;
  };

  /**
   * Gives a refused item back to its form, or lists it as refused when nobody is in front of the
   * form any more. Answers whether it is listed. One turn: nothing changes the list half way.
   */
  const giveBack = (key: string, refusal: RefusalCode, isFormOpen: () => boolean) =>
    inTurn(async () => {
      const items = await deps.load();
      if (!items.some((item) => key === item.key)) {
        return true;
      }
      const list = () =>
        deps.save(
          items.map((item) =>
            key === item.key ? { ...item, state: 'refused', refusal, nextAttemptAt: null } : item,
          ),
        );
      if (!isFormOpen()) {
        await list();
        return true;
      }
      await deps.save(items.filter((item) => key !== item.key));
      if (isFormOpen()) {
        return false;
      }
      // The form closed during that write: now only we have the item
      try {
        await list();
        return true;
      } catch (error) {
        console.warn('Could not keep a refused item:', error);
        return false;
      }
    });

  /**
   * Writes down how an attempt ended. If that fails the item stays `sending`: the next run asks
   * the server again with the same key.
   */
  const settle = async (key: string, update: (item: OutboxItem) => OutboxItem | null) => {
    try {
      await edit(key, update);
    } catch (error) {
      console.warn('Could not update the outbox:', error);
    }
  };

  const attempt = async (
    key: string,
    options: { isFormOpen: () => boolean; signal?: AbortSignal },
  ): Promise<Attempt> => {
    const taken = await edit(key, (item) => ({ ...item, state: 'sending' }));
    if (!taken?.after) {
      return { kind: 'gone' };
    }
    let item = taken.after;
    let mayBeSaved = 'waiting' !== taken.before.state;

    const fail = async (failure: SendFailure, error: unknown): Promise<Attempt> => {
      if ('refused' === failure.kind) {
        try {
          const kept = await giveBack(key, failure.code, options.isFormOpen);
          return { ...failure, kept, message: getErrorMessage(error, '') };
        } catch (writeError) {
          // Still listed, so the form must close, or it would be entered twice
          console.warn('Could not update the outbox:', writeError);
          return { kind: 'retry' };
        }
      }
      await settle(key, (current) => ({
        ...current,
        state: mayBeSaved ? 'unconfirmed' : 'waiting',
        // A session that ended says nothing about the item
        ...('signedOut' === failure.kind
          ? {}
          : {
              attempts: current.attempts + 1,
              nextAttemptAt: retryAt(current.attempts + 1, deps.now()),
            }),
      }));
      return failure;
    };

    const { photo } = item;
    if (photo && !photo.fileKey) {
      // An item is only sent after its photo's key is stored, so this one never was
      mayBeSaved = false;
      let fileKey: string;
      try {
        fileKey = await withLimit(UPLOAD_LIMIT_MS, options.signal, (signal) =>
          deps.uploadPhoto(photo, signal),
        );
      } catch (error) {
        return { ...(await fail(classifyUploadError(error), error)), noAnswer: gotNoAnswer(error) };
      }
      // Its owner may have signed out and in again meanwhile, which made it `waiting`, and changed
      // it: mark it once more, and leave it if this isn't its photo now
      const stored = await edit(key, (current) =>
        photo.uri === current.photo?.uri
          ? { ...current, state: 'sending', photo: { ...photo, fileKey } }
          : current,
      );
      if (photo.uri !== stored?.after?.photo?.uri) {
        return { kind: 'gone' };
      }
      item = stored.after;
    }

    let sent = false;
    try {
      await withLimit(SEND_LIMIT_MS, options.signal, (signal) => {
        sent = true;
        return deps.send(outgoing(item), signal);
      });
    } catch (error) {
      const failure = classifySendError(error);
      mayBeSaved ||= sent && 'unconfirmed' === failure.kind;
      return { ...(await fail(failure, error)), noAnswer: gotNoAnswer(error) };
    }
    await settle(key, () => null);
    return { kind: 'saved' };
  };

  let running: Promise<void> | null = null;
  /** Counts the flushes, so a run knows when another was asked for meanwhile. */
  let asked = 0;
  let ignorePauses = false;
  const tried = new Set<string>();

  /** Sends the next item, or answers null when none is left. */
  const sendNext = () =>
    oneAtATime(async () => {
      const items = await inTurn(deps.load);
      const [next] = items
        .filter(
          (item) =>
            'refused' !== item.state &&
            !held.has(item.key) &&
            !busy.has(item.key) &&
            !tried.has(item.key) &&
            (ignorePauses || isDue(item, deps.now())),
        )
        .sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
      if (!next) {
        return null;
      }
      // No await since the checks above: `hold` sees it is too late from here on
      busy.add(next.key);
      tried.add(next.key);
      try {
        return await attempt(next.key, { isFormOpen: () => false });
      } finally {
        busy.delete(next.key);
      }
    });

  const run = async () => {
    let unanswered = 0;
    try {
      for (;;) {
        const askedBefore = asked;
        const result = (await deps.isOffline().catch(() => false)) ? null : await sendNext();
        unanswered = result?.noAnswer ? unanswered + 1 : 0;
        const stop = !result || 'signedOut' === result.kind || MAX_UNANSWERED <= unanswered;
        // Asked again meanwhile, e.g. the connection is back: go on instead of stopping
        if (stop && askedBefore === asked) {
          return;
        }
        if (stop) {
          unanswered = 0;
        }
      }
    } catch (error) {
      console.warn('Could not send the waiting items:', error);
    } finally {
      running = null;
      ignorePauses = false;
    }
  };

  return {
    inTurn,
    change,
    edit,

    /** Sends what is waiting. Never rejects. During a run it joins it, with a new try for each. */
    flush: (trigger: FlushTrigger): Promise<void> => {
      asked += 1;
      ignorePauses ||= 'background' !== trigger;
      if ('background' !== trigger || !running) {
        tried.clear();
      }
      running ??= run();
      return running;
    },

    /**
     * Adds a new item and sends it while its form is open. Rejects only when it couldn't be
     * written down, and then it wasn't sent. A refused one is kept only if the form has closed.
     */
    saveNow: async (
      item: OutboxItem,
      timeoutMs: number,
      isFormOpen: () => boolean = () => true,
    ): Promise<SaveOutcome> => {
      const controller = new AbortController();
      let started = false;
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      busy.add(item.key);
      try {
        await change((items) => [...items, item]);
        const turn = oneAtATime(async (): Promise<Attempt> => {
          if (controller.signal.aborted) {
            return { kind: 'retry' };
          }
          started = true;
          return attempt(item.key, { isFormOpen, signal: controller.signal });
        }).catch((error: unknown): Attempt => {
          // It is in the list, so the form must close all the same
          console.warn('Could not send the new item:', error);
          return { kind: 'retry' };
        });
        const turnNeverCame = new Promise<Attempt>((resolve) => {
          const giveUp = () => !started && resolve({ kind: 'retry' });
          controller.signal.addEventListener('abort', giveUp);
          if (controller.signal.aborted) {
            giveUp();
          }
        });
        const result = await Promise.race([turn, turnNeverCame]);
        if ('refused' === result.kind) {
          const { code, message, kept } = result;
          return { refused: code, message, ...(kept ? { kept } : {}) };
        }
        return 'saved' === result.kind ? 'saved' : 'waiting';
      } finally {
        clearTimeout(timer);
        busy.delete(item.key);
      }
    },

    /** Keeps an item from being sent while it is edited. False when it is being sent already. */
    hold: (key: string) => {
      if (busy.has(key)) {
        return false;
      }
      held.add(key);
      return true;
    },
    release: (key: string) => {
      held.delete(key);
    },
  };
};
