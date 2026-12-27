/** What the form does once a save has ended without saving, kept free of React so tests pin it. */
import { AlreadySentError } from '@/lib/offline/outboxState';
import { type SaveOutcome } from '@/lib/offline/types';

/** The outbox has the item, and with it the photo. */
export const isInOutbox = (outcome: SaveOutcome) => 'string' === typeof outcome || !!outcome.kept;

type NextStep =
  /** It is in the waiting list, to be fixed there. */
  | { next: 'listed' }
  /** The form has closed, so what was typed is gone. */
  | { next: 'notSaved'; reason: string }
  /** The form has closed; the waiting item is still there as it was before. */
  | { next: 'changesNotSaved' }
  /** The server converts into a currency the form didn't know. */
  | { next: 'refreshCurrency' }
  /** The waiting item was sent before it could be changed. */
  | { next: 'tooLate' }
  | { next: 'say'; message: string }
  | {
      next: 'say';
      key: 'fx.box.none.save' | 'offline.refused.photo.body' | 'common.something_went_wrong';
    };

export const afterRefusal = (
  { refused, message, kept }: Exclude<SaveOutcome, string>,
  isFormOpen: boolean,
): NextStep => {
  if (kept) {
    return { next: 'listed' };
  }
  const isCode = 'currency_changed' === refused || 'rate_needed' === refused || 'photo' === refused;
  if (!isFormOpen) {
    return { next: 'notSaved', reason: isCode ? '' : message };
  }
  switch (refused) {
    case 'currency_changed':
      return { next: 'refreshCurrency' };
    case 'rate_needed':
      return { next: 'say', key: 'fx.box.none.save' };
    case 'photo':
      return { next: 'say', key: 'offline.refused.photo.body' };
    default:
      return message
        ? { next: 'say', message }
        : { next: 'say', key: 'common.something_went_wrong' };
  }
};

/** The outbox couldn't write down the new item, or the change to a waiting one (`isChange`). */
export const afterFailedSave = (
  error: unknown,
  isFormOpen: boolean,
  isChange: boolean,
): NextStep => {
  if (error instanceof AlreadySentError) {
    return { next: 'tooLate' };
  }
  if (isFormOpen) {
    return { next: 'say', key: 'common.something_went_wrong' };
  }
  return isChange ? { next: 'changesNotSaved' } : { next: 'notSaved', reason: '' };
};
