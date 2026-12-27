/** Saving one payment from its sheet: recorded at most once, however often Save is tapped. */
import { type createOutbox } from '@/lib/offline/outbox';
import {
  type OutboxItem,
  type OutboxState,
  type RefusalCode,
  type SaveOutcome,
} from '@/lib/offline/types';

/** The server said no: the payment isn't kept, and the sheet stays open with the reason. */
export class PaymentRefusedError extends Error {
  constructor(
    readonly code: RefusalCode,
    message: string,
  ) {
    super(message);
  }
}

type Outbox = ReturnType<ReturnType<typeof createOutbox>['getState']>;

/** For one opened sheet. */
export const createPaymentSave = () => {
  let recorded: 'saved' | 'waiting' | 'refused' | null = null;

  return {
    isRecorded: () => null !== recorded,
    /**
     * `record` writes the payment down, or answers null when the form isn't ready. Once it is saved
     * or waiting, another Save only answers the same: closing the sheet may have failed, and
     * recording it again would be a second payment. A refusal throws, unless the sheet was closed
     * meanwhile and the outbox kept the payment: then the answer is 'refused'.
     */
    save: async (record: () => Promise<SaveOutcome | null>) => {
      if (null === recorded) {
        const outcome = await record();
        if (null === outcome || 'object' !== typeof outcome) {
          recorded = outcome;
        } else if (outcome.kept) {
          recorded = 'refused';
        } else {
          throw new PaymentRefusedError(outcome.refused, outcome.message);
        }
      }
      return recorded;
    },
  };
};

/** 'too_late': it is being sent or checked. 'gone': it isn't in the list any more. */
export type Opened = OutboxItem | 'too_late' | 'gone';

/**
 * Opens a waiting payment to change it: `onOpened` gets it, held so it isn't sent meanwhile, or
 * why it can't be changed. Returns what to run when the sheet closes, however it does: the payment
 * is let go and sent.
 */
export const openToEdit = (
  { hold, release, flush, items }: Pick<Outbox, 'hold' | 'release' | 'flush' | 'items'>,
  key: string,
  onOpened: (opened: Opened) => void,
) => {
  const item = items.find((candidate) => key === candidate.key);
  if (!item || !hold(key)) {
    onOpened(item ? 'too_late' : 'gone');
    return undefined;
  }
  onOpened(item);
  return () => {
    release(key);
    void flush('manual');
  };
};

/** Where a payment that couldn't be opened stands. A locked one only leaves the list once sent. */
export const tooLateText = (opened: 'too_late' | 'gone', state: OutboxState | undefined) => {
  switch (state) {
    case 'sending':
      return 'offline.sheet_sending_payment' as const;
    case 'refused':
      return 'offline.state.refused_payment' as const;
    case 'waiting':
      return 'offline.state.waiting' as const;
    case 'unconfirmed':
      return 'offline.sheet_check_title_payment' as const;
    case undefined:
      return 'too_late' === opened
        ? ('balances.settle.saved' as const)
        : ('offline.sheet_check_title_payment' as const);
  }
};
