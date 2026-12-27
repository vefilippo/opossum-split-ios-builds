/** What the screens take from the outbox: the tab's badge, the Balances row, the list's parts. */
import { countRefused, countWaiting } from '@/lib/offline/outboxState';
import { type OutboxItem } from '@/lib/offline/types';

import { type WaitingCounts } from './waitingText';

export const waitingSections = (items: OutboxItem[]) => ({
  toFix: items.filter((item) => 'refused' === item.state),
  queue: items.filter((item) => 'refused' !== item.state),
});

export const waitingCounts = (items: OutboxItem[]): WaitingCounts => {
  const refused = countRefused(items);
  return {
    waiting: countWaiting(items),
    refused,
    refusedKind: 1 === refused ? waitingSections(items).toFix[0]?.kind : undefined,
  };
};

/** On the Balances tab. A refused item needs the person, so it comes before any count. */
export const tabBadge = (items: OutboxItem[]) => {
  const { waiting, refused } = waitingCounts(items);
  if (0 < refused) {
    return '!';
  }
  return 0 < waiting ? String(waiting) : null;
};

/**
 * For an empty list: whether to show the error with Retry. A saved empty list may be out of date
 * online; offline the screen says already how old it is.
 */
export const isLoadError = (
  query: { data: unknown; isError: boolean },
  { offline }: { offline: boolean },
) => query.isError && (undefined === query.data || !offline);

/** Nothing to show, and the answer holds: the empty state, whose own button replaces the FAB. */
export const isEmptyForSure = (
  query: { data: unknown; isError: boolean },
  { offline, count }: { offline: boolean; count: number },
) => undefined !== query.data && 0 === count && !isLoadError(query, { offline });

/** Found something, but a page that failed may hold more. */
export const isPartialSearch = (
  { isError }: { isError: boolean },
  { query, count }: { query: string; count: number },
) => isError && '' !== query && 0 < count;

/** For `useUpdatedLabel`: a screen is only as recent as the oldest answer it shows. */
export const oldestUpdate = (...queries: { dataUpdatedAt: number }[]) => {
  // React Query's 0 is "never"
  const times = queries.map((query) => query.dataUpdatedAt).filter((time) => 0 < time);
  return times.length ? Math.min(...times) : undefined;
};
