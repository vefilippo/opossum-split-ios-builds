/**
 * The ECB rate for a day between two currencies, and where the conversion stands, read the same
 * way as on the website (~/utils/fxStatus).
 */
import { type EcbResult, type FxStatus, fxStatusFrom } from '~/utils/fxStatus';

import { api } from '@/lib/api';

import { askAgain } from './askAgain';

export const useFxStatus = (
  currency: string,
  target: string,
  day: string,
  manualRate: string | null,
): FxStatus => {
  const utils = api.useUtils();
  const question = { from: currency, to: target, day };
  const query = api.user.fxRate.useQuery(question, {
    enabled: currency !== target,
    staleTime: 60 * 60 * 1000,
    retry: false,
  });
  return fxStatusFrom({
    currency,
    target,
    manualRate,
    ecb: query.data as EcbResult | undefined,
    isFetching: query.isFetching,
    refetch: () => {
      askAgain({
        cancel: () => utils.user.fxRate.cancel(question),
        refetch: () => query.refetch(),
      }).catch(console.warn);
    },
  });
};
