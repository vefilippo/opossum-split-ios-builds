import { useEffect, useState } from 'react';

import { api } from '@/lib/api';
import { useRateRetries } from '@/lib/fx/askAgain';
import { useIsOffline } from '@/lib/offline/useUpdatedAt';

import { isRateOutOfReach } from './rateLater';

const TIMEOUT_MS = 10_000;

/**
 * The ECB rate can't be asked for now: no connection, or no answer although the phone reports one.
 * The server gets it as it saves the expense, so Save doesn't have to wait for it.
 */
export const useIsRateLater = (currency: string, target: string, day: string) => {
  const isOffline = useIsOffline();
  // Only watches the question `useFxStatus` asks
  const { error, isFetching } = api.user.fxRate.useQuery(
    { from: currency, to: target, day },
    { enabled: false },
  );
  const retries = useRateRetries((state) => state.count);
  const question = `${currency}-${target}-${day}-${retries}`;
  const [unanswered, setUnanswered] = useState<string>();
  useEffect(() => {
    if (!isFetching) {
      return;
    }
    const timer = setTimeout(() => setUnanswered(question), TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [isFetching, question]);

  return isRateOutOfReach({
    isConverting: currency !== target,
    isOffline,
    isFetching,
    isOverdue: unanswered === question,
    error,
  });
};
