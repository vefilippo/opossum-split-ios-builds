/** When the open app sends what waits, and what follows. The hook is providers/useSendWaiting.ts. */
import { countWaiting } from './outboxState';
import { type FlushTrigger } from './sender';
import { type OutboxItem } from './types';

/** Items sent within this long of each other share a refresh. */
const MERGE_MS = 1000;
/** Most items are sent at once: only one still here after this is worth a job in Android. */
const WAITS_MS = 5000;

export type SendWaitingDeps = {
  outbox: {
    items: () => OutboxItem[];
    /** Called with the list after and before each change. */
    onItems: (listener: (items: OutboxItem[], before: OutboxItem[]) => void) => () => void;
    load: () => Promise<void>;
    flush: (trigger: FlushTrigger) => Promise<void>;
  };
  /** The same person as at the start is still signed in. */
  isCurrent: () => boolean;
  isInFront: () => boolean;
  /** The balances and lists that sent items change. */
  refresh: () => void;
  /** Whether Android should also send with the app closed. */
  setBackgroundSending: (on: boolean) => void;
  /** Runs once after `ms`, unless what it returns is called. */
  later: (run: () => void, ms: number) => () => void;
};

/** Sends for one signed-in person, until `stop`. */
export const createSendWaiting = (deps: SendWaitingDeps) => {
  const { outbox } = deps;
  let loaded = false;
  let stopped = false;
  let inBackground: boolean | null = null;
  let cancelRegister: (() => void) | null = null;
  /** While set, a refresh was just made and the next one waits. */
  let cancelPause: (() => void) | null = null;
  let sentSince = false;
  let runJoined = false;

  const isOver = () => stopped || !deps.isCurrent();

  const switchBackground = (on: boolean) => {
    cancelRegister?.();
    cancelRegister = null;
    if (on !== inBackground) {
      inBackground = on;
      deps.setBackgroundSending(on);
    }
  };

  /** At once when the app is left: its timers may not run any more. */
  const updateBackground = (leaving = false) => {
    if (isOver() || !loaded) {
      return;
    }
    if (0 === countWaiting(outbox.items())) {
      switchBackground(false);
    } else if (leaving || !deps.isInFront()) {
      switchBackground(true);
    } else if (!inBackground) {
      cancelRegister ??= deps.later(() => updateBackground(true), WAITS_MS);
    }
  };

  const refresh = () => {
    sentSince = false;
    if (!isOver()) {
      deps.refresh();
    }
  };

  const refreshSoon = () => {
    if (cancelPause) {
      sentSince = true;
      return;
    }
    refresh();
    cancelPause = deps.later(() => {
      cancelPause = null;
      if (sentSince) {
        refreshSoon();
      }
    }, MERGE_MS);
  };

  const unsubscribe = outbox.onItems((items, before) => {
    if (isOver() || !loaded) {
      return;
    }
    updateBackground();
    const keys = new Set(items.map((item) => item.key));
    // One the person deletes is never being sent
    if (!before.some((item) => 'sending' === item.state && !keys.has(item.key))) {
      return;
    }
    refreshSoon();
    if (!runJoined) {
      // Whoever started the run, this joins it and waits for its end
      runJoined = true;
      void outbox.flush('background').finally(() => {
        runJoined = false;
        if (sentSince) {
          refresh();
        }
      });
    }
  });

  const send = async (trigger: FlushTrigger) => {
    if (isOver()) {
      return;
    }
    try {
      if (!loaded) {
        // Tried again at every trigger: the file may be readable then
        await outbox.load();
        loaded = !isOver();
        updateBackground();
      }
    } catch (error) {
      console.warn('Could not load the waiting items:', error);
      return;
    }
    if (!isOver()) {
      await outbox.flush(trigger);
    }
  };

  return {
    send,
    /** Now and then: a save that got no answer isn't tried again by itself. */
    tick: async () => {
      if (deps.isInFront() && (!loaded || 0 < countWaiting(outbox.items()))) {
        await send('background');
      }
    },
    /** The app is no longer in front. */
    leave: () => updateBackground(true),
    stop: () => {
      stopped = true;
      cancelRegister?.();
      cancelPause?.();
      unsubscribe();
    },
  };
};
