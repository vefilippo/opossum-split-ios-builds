import { onlineManager } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { api } from '@/lib/api';
import { usePhoneState } from '@/lib/offline/phoneState';
import { PREFETCH_STALE_TIME, createPrefetch, friendsWithBalance } from '@/lib/offline/prefetch';
import { savedCache, useSavedDataReady } from '@/lib/offline/savedData';
import { getAuthToken } from '@/store/authStore';

const OPTIONS = { staleTime: PREFETCH_STALE_TIME };

/** Fetches ahead for offline use: on opening, when the app returns to the front or gets online. */
export const usePrefetch = () => {
  const utils = api.useUtils();
  const ready = useSavedDataReady();

  useEffect(() => {
    const token = getAuthToken();
    if (!ready || !token) {
      return;
    }

    let stopped = false;
    const run = createPrefetch({
      now: Date.now,
      canRun: () => !stopped && !usePhoneState.getState().offline && token === getAuthToken(),
      lastRunAt: savedCache.fetchedAheadAt,
      setLastRunAt: savedCache.setFetchedAheadAt,
      fetchLists: async () => {
        const [groups, { balances }] = await Promise.all([
          utils.group.getAllGroupsWithBalances.fetch(undefined, OPTIONS),
          utils.user.getBalances.fetch(undefined, OPTIONS),
          utils.group.getAllGroups.fetch(undefined, OPTIONS),
          utils.user.getFriends.fetch(undefined, OPTIONS),
          // The add form can't open without it
          utils.user.me.fetch(undefined, OPTIONS),
        ]);
        return { groups, friendIds: friendsWithBalance(balances) };
      },
      // Together, so they travel in one request
      fetchGroup: (groupId, withExpenses) =>
        Promise.all([
          utils.group.getGroupDetails.fetch({ groupId }, OPTIONS),
          ...(withExpenses
            ? [
                utils.group.getExpenses.fetch({ groupId }, OPTIONS),
                utils.group.getGroupTotals.fetch({ groupId }, OPTIONS),
              ]
            : []),
        ]),
      fetchFriend: (friendId) =>
        Promise.all([
          utils.user.getFriend.fetch({ friendId }, OPTIONS),
          utils.user.getBalanceBreakdownWithFriend.fetch({ friendId }, OPTIONS),
        ]),
    });

    void run();
    const unsubscribe = onlineManager.subscribe(() => void run());
    const subscription = AppState.addEventListener('change', (state) => {
      if ('active' === state) {
        void run();
      }
    });
    return () => {
      stopped = true;
      // Unmounted, or signed out: erasing the saved data clears `ready`
      run.stop();
      unsubscribe();
      subscription.remove();
    };
  }, [ready, utils]);
};
