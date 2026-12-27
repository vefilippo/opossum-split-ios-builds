/** One background run, apart from the app's real parts so it can be tested (sendInBackground.ts). */
import { countWaiting } from './outboxState';
import { type OutboxItem } from './types';

export type BackgroundParts = {
  /** Reads the saved session, unless the app is open and has done so. */
  hydrate: () => Promise<void>;
  signedInAs: () => number | null;
  load: (userId: number) => Promise<void>;
  flush: () => Promise<void>;
  items: () => OutboxItem[];
  /** Resolves once a session ended by a 401 has been cleared. */
  sessionSettled: () => Promise<void>;
  stopSending: () => Promise<void>;
  /** Rejects after the longest a run may take. */
  deadline: () => { reached: Promise<never>; cancel: () => void };
};

/** Always settles; rejects when it couldn't send, and Android tries again later. */
export const runInBackground = async (parts: BackgroundParts) => {
  const work = async () => {
    await parts.hydrate();
    const userId = parts.signedInAs();
    if (null !== userId) {
      await parts.load(userId);
      await parts.flush();
      await parts.sessionSettled();
    }
    if (null === parts.signedInAs() || 0 === countWaiting(parts.items())) {
      await parts.stopSending();
    }
  };
  const { reached, cancel } = parts.deadline();
  try {
    await Promise.race([work(), reached]);
  } finally {
    cancel();
  }
};
