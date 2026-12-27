/**
 * The outbox: expenses and payments saved on this phone and not yet on the server. Works without
 * a screen (`getState()`), so a background task can load it and send. The list in memory is always
 * the one on disk: every change is written first, one after the other.
 */
import { create } from 'zustand';

import { type TextFiles } from './files';
import { OUTBOX_FILE, parseOutbox, serializeOutbox } from './outboxFile';
import { AlreadySentError, afterInterruption, isLocked } from './outboxState';
import { SignedOutError } from './sendError';
import { type FlushTrigger, type SenderDeps, createSender } from './sender';
import { type NewItem, type OutboxItem, type OutboxPhoto, type SaveOutcome } from './types';

/** Set-aside files are numbered without gaps; the first has no number. */
const damagedFile = (number: number) =>
  1 === number ? 'outbox.damaged.json' : `outbox.damaged.${number}.json`;

/** How long Save waits for the server before the form closes and the item waits instead. */
const SAVE_TIMEOUT_MS = 10_000;

export type OutboxDeps = Pick<SenderDeps, 'now' | 'isOffline' | 'send' | 'uploadPhoto'> & {
  files: TextFiles;
  deletePhoto: (uri: string) => Promise<void>;
  newId: () => string;
  /** Whose session requests are made with right now, or null. Checked before every request. */
  signedInAs: () => number | null;
};

type OutboxStore = {
  /** The loaded person's items, oldest first. */
  items: OutboxItem[];
  /** Items that couldn't be read were set aside, so some may be missing from the list. */
  damaged: boolean;
  /** Shows this person's items. Safe to call again, also while sending. */
  load: (userId: number) => Promise<void>;
  /**
   * Rejects only when the item couldn't be written down; it isn't kept or sent then. `isFormOpen`
   * is asked when the server refuses: with nobody in front of the form, the item stays in the list.
   */
  saveNew: (
    item: NewItem,
    options: { online: boolean; isFormOpen?: () => boolean },
  ) => Promise<SaveOutcome>;
  /** Changes an item under the same key. Rejects when it is locked, sent (`AlreadySentError`) or gone. */
  replace: (key: string, item: NewItem) => Promise<void>;
  /** Rejects when it is locked or sent (`AlreadySentError`). */
  remove: (key: string) => Promise<void>;
  /** Sends a refused item again, as it is. */
  retry: (key: string) => Promise<void>;
  /** Not sent while it is being edited. False: too late, or it's locked, so don't open it. */
  hold: (key: string) => boolean;
  /** Ends `hold`. Flush afterwards: a connection that returned meanwhile skipped the item. */
  release: (key: string) => void;
  flush: (trigger: FlushTrigger) => Promise<void>;
  /** The person has read the message: deletes what was set aside. */
  dismissDamaged: () => Promise<void>;
  /** Everyone's items on this phone, their photos and what was set aside. Rejects if any is left. */
  eraseAll: () => Promise<void>;
};

/** Only a form's own fields: a caller passing a whole item can't change its key or owner. */
const pickNewItem = ({ kind, request, summary, photo, draft }: NewItem): NewItem => ({
  kind,
  request,
  summary,
  photo,
  draft,
});

const FRESH = { state: 'waiting', refusal: null, attempts: 0, nextAttemptAt: null } as const;

export const createOutbox = (deps: OutboxDeps) =>
  create<OutboxStore>()((set, get) => {
    /** Everyone's items, as on disk. Null until the file has been read. */
    let all: OutboxItem[] | null = null;
    let userId: number | null = null;
    /** Whose items may be shown: set at once by `load`, before the changes still queued are done. */
    let shownUserId: number | null = null;
    /** Sent since the app started: telling "already sent" from "deleted before". */
    const sentKeys = new Set<string>();

    const mine = () => (all ?? []).filter((item) => userId === item.userId);

    const showItems = () => set({ items: userId === shownUserId ? mine() : [] });

    const deletePhoto = (photo: OutboxPhoto | null) => {
      if (photo) {
        deps
          .deletePhoto(photo.uri)
          .catch((error: unknown) => console.warn('Could not delete a photo:', error));
      }
    };

    const assertSignedInAs = (owner: number | undefined) => {
      if (owner !== deps.signedInAs()) {
        throw new SignedOutError('This item belongs to someone who is not signed in');
      }
    };

    /** For an item that isn't in the list any more. */
    const assertNotSent = (key: string) => {
      if (sentKeys.has(key)) {
        throw new AlreadySentError('It was already sent');
      }
    };

    const load = async () => {
      if (!all) {
        // Going on would write over items nobody has read yet
        throw new Error('The outbox is not loaded');
      }
      return all;
    };

    const sender = createSender({
      now: deps.now,
      isOffline: deps.isOffline,
      load: async () => {
        await load();
        return mine();
      },
      save: async (items) => {
        const next = [...(await load()).filter((item) => userId !== item.userId), ...items];
        await deps.files.writeText(OUTBOX_FILE, serializeOutbox(next));
        all = next;
        showItems();
      },
      send: async (item, signal) => {
        assertSignedInAs(item.userId);
        await deps.send(item, signal);
        sentKeys.add(item.key);
        deletePhoto(item.photo);
      },
      uploadPhoto: async (photo, signal) => {
        assertSignedInAs(all?.find((item) => photo.uri === item.photo?.uri)?.userId);
        return deps.uploadPhoto(photo, signal);
      },
    });

    /** The texts set aside so far. They stay until dismissed: the message may not be seen yet. */
    const readDamaged = async () => {
      const texts: string[] = [];
      for (;;) {
        const text = await deps.files.readText(damagedFile(texts.length + 1));
        if (null === text) {
          return texts;
        }
        texts.push(text);
      }
    };

    const removeDamaged = async () => {
      const { length } = await readDamaged();
      // The last one first: stopped half way, there is still no gap
      for (let number = length; 0 < number; number -= 1) {
        await deps.files.remove(damagedFile(number));
      }
      set({ damaged: false });
    };

    const readFile = async () => {
      const text = await deps.files.readText(OUTBOX_FILE);
      const parsed = parseOutbox(text);
      const setAside = await readDamaged();
      if (null === text || (parsed.ok && !parsed.damaged)) {
        return { items: parsed.ok ? parsed.items : [], damaged: 0 < setAside.length };
      }
      // Already there when the app stopped before the next step
      if (!setAside.includes(text)) {
        await deps.files.writeText(damagedFile(setAside.length + 1), text);
      }
      if (parsed.ok) {
        await deps.files.writeText(OUTBOX_FILE, serializeOutbox(parsed.items));
        return { items: parsed.items, damaged: true };
      }
      await deps.files.remove(OUTBOX_FILE);
      return { items: [], damaged: true };
    };

    return {
      items: [],
      damaged: false,

      load: (nextUserId) => {
        if (nextUserId !== shownUserId) {
          shownUserId = nextUserId;
          set({ items: [] });
        }
        return sender.inTurn(async () => {
          if (!all) {
            const file = await readFile();
            all = file.items;
            set({ damaged: file.damaged });
          } else if (userId !== nextUserId) {
            // Someone else's request may still be under way, and its answer won't be noted
            all = all.map(afterInterruption);
          }
          userId = nextUserId;
          showItems();
        });
      },

      saveNew: async (item, { online, isFormOpen }) => {
        if (null === userId) {
          throw new Error('The outbox is not loaded');
        }
        assertSignedInAs(userId);
        const added: OutboxItem = {
          ...pickNewItem(item),
          ...FRESH,
          key: deps.newId(),
          userId,
          createdAt: new Date(deps.now()).toISOString(),
        };
        if (online) {
          return sender.saveNow(added, SAVE_TIMEOUT_MS, isFormOpen);
        }
        await sender.change((items) => [...items, added]);
        return 'waiting';
      },

      replace: async (key, item) => {
        const edited = await sender.edit(key, (current) => {
          if (isLocked(current)) {
            throw new Error('It may already be saved, so it can’t be changed');
          }
          const samePhoto = item.photo && item.photo.uri === current.photo?.uri;
          return {
            ...current,
            ...pickNewItem(item),
            ...FRESH,
            // The form may not know the photo was uploaded already
            photo: samePhoto ? { ...current.photo!, ...item.photo } : item.photo,
          };
        });
        if (!edited) {
          assertNotSent(key);
          throw new Error('It is no longer waiting, so it can’t be changed');
        }
        if (edited.before.photo?.uri !== item.photo?.uri) {
          deletePhoto(edited.before.photo);
        }
      },

      remove: async (key) => {
        const edited = await sender.edit(key, (current) => {
          if (isLocked(current)) {
            throw new Error('It may already be saved, so it can’t be deleted');
          }
          return null;
        });
        if (!edited) {
          assertNotSent(key);
          return;
        }
        deletePhoto(edited.before.photo);
      },

      retry: async (key) => {
        await sender.edit(key, (current) =>
          'refused' === current.state ? { ...current, ...FRESH } : current,
        );
        await sender.flush('manual');
      },

      hold: (key) => {
        const item = get().items.find((candidate) => key === candidate.key);
        return !!item && !isLocked(item) && sender.hold(key);
      },
      release: sender.release,
      flush: sender.flush,

      dismissDamaged: () => sender.inTurn(removeDamaged),

      eraseAll: () =>
        sender.inTurn(async () => {
          const erased = all ?? [];
          const steps = await Promise.allSettled([
            deps.files.remove(OUTBOX_FILE).then(() => {
              // At once: a later write must not bring them back
              all = [];
              showItems();
              // Only now: a list still on disk needs them
              erased.forEach((item) => deletePhoto(item.photo));
            }),
            removeDamaged(),
          ]);
          const failed = steps.find((step) => 'rejected' === step.status);
          if (failed) {
            throw failed.reason;
          }
        }),
    };
  });
