import {
  type CurrencyBalance,
  groupListSections,
  toCurrencyBalances,
} from '~/utils/balanceSummary';

type GroupLike = { balances: Record<string, number>; expenses: { expenseDate: Date }[] };

/**
 * The Groups tab as the website's src/pages/groups.tsx: groups with something open, settled
 * groups, archived groups; each card's last expense date and your open balances.
 */
export const groupsView = <G extends GroupLike>(groups: readonly G[], archived: readonly G[]) => {
  const { open, square } = groupListSections(groups);
  return {
    open,
    settled: square,
    archived: [...archived],
    /** The date of the group's newest expense (the server sends only that one), or null. */
    lastDate: (group: G): Date | null => group.expenses[0]?.expenseDate ?? null,
    /** Your balances in the group, a cent or more. */
    openBalances: (group: G): CurrencyBalance[] =>
      toCurrencyBalances(group.balances).filter((balance) => 1 <= Math.abs(balance.cents)),
  };
};
