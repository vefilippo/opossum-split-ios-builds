/** Which server answers are kept on the phone. Never feedback, deletion info or upload links. */
import { type QueryClient } from '@tanstack/react-query';

import { type RouterOutputs } from '@/lib/api';

const SAVED = {
  user: [
    'me',
    'getFriends',
    'getFriend',
    'getBalances',
    'getBalancesWithFriend',
    'getBalanceBreakdownWithFriend',
    'getExpensesWithFriend',
    'getExpenseDetails',
    'getActivity',
    'getAppConfig',
  ],
  group: [
    'getAllGroups',
    'getAllGroupsWithBalances',
    'getGroupDetails',
    'getExpenses',
    'getGroupTotals',
  ],
  recurring: ['getGroupRules', 'getRule'],
} satisfies { [Router in keyof RouterOutputs]?: (keyof RouterOutputs[Router])[] };

const EXPENSE_DETAILS = 'user.getExpenseDetails';
const EXPENSE_LISTS = ['group.getExpenses', 'user.getExpensesWithFriend'];

const SAVED_PATHS = Object.entries(SAVED).flatMap(([router, names]) =>
  names.map((name) => [router, name]),
);
const SAVED_NAMES = new Set(SAVED_PATHS.map((path) => path.join('.')));

/** tRPC's keys are `[[router, procedure], { input, type }]`. */
export const isSavedKey = (queryKey: readonly unknown[]) => {
  const [path] = queryKey;
  return Array.isArray(path) && SAVED_NAMES.has(path.join('.'));
};

/** What goes first when there is too much to save: 2 before 1, and 0 never. */
export const dropRank = (queryKey: readonly unknown[]): 0 | 1 | 2 => {
  const name = (queryKey[0] as string[]).join('.');
  if (EXPENSE_DETAILS === name) {
    return 2;
  }
  return EXPENSE_LISTS.includes(name) ? 1 : 0;
};

/** Saved answers stay in memory too: one that was dropped there would be missing from the next file. */
export const keepSavedQueries = (client: QueryClient) =>
  SAVED_PATHS.forEach((path) => client.setQueryDefaults([path], { cacheTime: Infinity }));

/** Paged answers (Activity) are saved with their first page only. */
export const firstPageOnly = (data: unknown): unknown => {
  const paged = data as { pages?: unknown; pageParams?: unknown } | null;
  return Array.isArray(paged?.pages) && Array.isArray(paged.pageParams)
    ? { pages: paged.pages.slice(0, 1), pageParams: paged.pageParams.slice(0, 1) }
    : data;
};
