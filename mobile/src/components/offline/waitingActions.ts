/** Deleting or changing a waiting item without losing the race against its own sending. */
import { type createOutbox } from '@/lib/offline/outbox';
import { AlreadySentError } from '@/lib/offline/outboxState';
import { type OutboxItem } from '@/lib/offline/types';

type Outbox = ReturnType<ReturnType<typeof createOutbox>['getState']>;

type FailureDeps = {
  /** It was sent before the change could be made. */
  onAlreadySent: () => void;
  onFailed: () => void;
};

type DeleteDeps = FailureDeps & {
  outbox: Pick<Outbox, 'hold' | 'release' | 'flush' | 'remove'>;
  ask: (answers: { onConfirm: () => void; onCancel: () => void }) => void;
  /** It is being sent right now. */
  onTooLate: () => void;
  /** Whether the question is open: a second tap on Delete must not ask again. */
  question: { current: boolean };
};

const report = (error: unknown, { onAlreadySent, onFailed }: FailureDeps) => {
  if (error instanceof AlreadySentError) {
    onAlreadySent();
    return;
  }
  console.warn('Could not change a waiting item:', error);
  onFailed();
};

/** Held while the question is open, so "Delete" can't come after it was sent. */
export const deleteWaiting = (
  { key }: OutboxItem,
  { outbox, ask, onTooLate, question, ...failure }: DeleteDeps,
) => {
  if (question.current) {
    return;
  }
  if (!outbox.hold(key)) {
    onTooLate();
    return;
  }
  question.current = true;
  const keep = () => {
    question.current = false;
    outbox.release(key);
    // A connection that returned meanwhile skipped it
    void outbox.flush('manual');
  };
  const remove = async () => {
    try {
      await outbox.remove(key);
      question.current = false;
      outbox.release(key);
    } catch (error) {
      report(error, failure);
      keep();
    }
  };
  ask({ onConfirm: () => void remove(), onCancel: keep });
};

/** For an item refused because of its photo. */
export const sendWithoutPhoto = async (
  item: OutboxItem,
  { outbox, ...failure }: FailureDeps & { outbox: Pick<Outbox, 'replace' | 'flush'> },
) => {
  try {
    await outbox.replace(item.key, { ...item, photo: null });
  } catch (error) {
    report(error, failure);
    return;
  }
  await outbox.flush('manual');
};
