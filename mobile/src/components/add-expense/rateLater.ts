/** When a missing ECB rate can wait for the server, kept free of React so tests pin it. */
import { type FxStatus } from '~/utils/fxStatus';

import { gotNoAnswer } from '@/lib/offline/sendError';

/** No connection, or no answer although the phone reports one. */
export const isRateOutOfReach = ({
  isConverting,
  isOffline,
  isFetching,
  isOverdue,
  error,
}: {
  isConverting: boolean;
  isOffline: boolean;
  isFetching: boolean;
  /** This question has gone without an answer for too long. */
  isOverdue: boolean;
  error: unknown;
}) =>
  isConverting &&
  (isOffline || (isFetching && isOverdue) || (null !== error && gotNoAnswer(error)));

export type RateRule = {
  /** `useIsRateLater` */
  isRateLater: boolean;
  /** An edit of a saved expense: the server converts only new ones later. */
  isEdit: boolean;
};

const isNotCovered = ({ ecb }: FxStatus) => !!ecb && !ecb.ok && 'notCovered' === ecb.reason;

/**
 * No rate yet, and none needed: the server gets it as it saves. A currency the ECB is known not to
 * cover still needs a typed one: it would be refused.
 */
export const convertsLater = (status: FxStatus, { isRateLater, isEdit }: RateRule) =>
  status.converting && isRateLater && !isEdit && !status.rate && !isNotCovered(status);

/** An edit can't leave its rate for later, so one that is out of reach has failed. */
const hasGivenUp = ({ isRateLater, isEdit }: RateRule) => isEdit && isRateLater;

/** The status without the wait for an answer an edit has given up on. */
export const withoutLostWait = (status: FxStatus, rule: RateRule): FxStatus =>
  hasGivenUp(rule) ? { ...status, loading: false } : status;

/** What the conversion box shows. Null: nothing beside the field for the rate. */
export const fxBoxKind = (status: FxStatus, rule: RateRule) => {
  if (convertsLater(status, rule)) {
    return 'later';
  }
  if (withoutLostWait(status, rule).loading) {
    return 'loading';
  }
  if (status.rate) {
    return 'rate';
  }
  if (isNotCovered(status)) {
    return 'notCovered';
  }
  // Without an answer there is no reason either, but it has to say something and offer to try again
  return status.ecb || !status.invalid || hasGivenUp(rule) ? 'failed' : null;
};
