import { useEffect, useState } from 'react';

import { useIsOffline } from '@/lib/offline/useUpdatedAt';

import { FIRST_REFRESH_LIMIT_MS, isFirstRefreshOver } from './balanceChange';

/** The refresh that started when the sheet opened: whether it still runs, and whether it is over. */
export const useFirstRefresh = ({
  fetchStatus,
  failureCount,
}: {
  fetchStatus: string;
  failureCount: number;
}) => {
  const offline = useIsOffline();
  const [openFor, setOpenFor] = useState<number | null>(null);
  const [refreshed, setRefreshed] = useState(false);

  useEffect(() => {
    // By the first timer the query has started its own fetch, so its failures are this one's
    const timers = [0, FIRST_REFRESH_LIMIT_MS].map((ms) => setTimeout(() => setOpenFor(ms), ms));
    return () => timers.forEach(clearTimeout);
  }, []);

  const over = isFirstRefreshOver(refreshed, { openFor, fetchStatus, failureCount, offline });
  if (over && !refreshed) {
    // `refreshed` is still false in this pass: the balances that came with its end may be followed
    setRefreshed(true);
  }
  return { refreshing: !over, refreshed };
};
