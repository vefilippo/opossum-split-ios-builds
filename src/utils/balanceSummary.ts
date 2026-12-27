import { moneyDirection } from './appMoney';

/** An amount in one currency, in integer cents. */
export type CurrencyBalance = { currency: string; cents: number };

/**
 * The balances screen header: totals in the user's main currency (net, owed, owe, and how many
 * people on each side), and the other currencies summed apart. Nothing is converted.
 */
export const summarizeBalances = (
  rows: readonly { friendId: number; currency: string; cents: number }[],
  mainCurrency: string,
) => {
  let owed = 0;
  let owe = 0;
  const owedBy = new Set<number>();
  const owedTo = new Set<number>();
  const other = new Map<string, number>();

  for (const row of rows) {
    if (row.currency !== mainCurrency) {
      other.set(row.currency, (other.get(row.currency) ?? 0) + row.cents);
      continue;
    }
    const direction = moneyDirection(row.cents);
    if ('owed' === direction) {
      owed += row.cents;
      owedBy.add(row.friendId);
    } else if ('owe' === direction) {
      owe -= row.cents;
      owedTo.add(row.friendId);
    }
  }

  return {
    net: owed - owe,
    owed,
    owe,
    owedPeople: owedBy.size,
    owePeople: owedTo.size,
    other: [...other.entries()]
      .filter(([, cents]) => 'settled' !== moneyDirection(cents))
      .map(([currency, cents]) => ({ currency, cents }))
      .sort((a, b) => a.currency.localeCompare(b.currency)),
  };
};

/**
 * The currency the balances header totals in. The account's main currency while it has anything
 * outstanding; otherwise the open currency shared with the most people (then the larger amount,
 * then by code), so an account left on the default never headlines an empty total. Nothing open:
 * the main currency.
 */
export const headlineCurrency = (
  rows: readonly { friendId: number; currency: string; cents: number }[],
  mainCurrency: string,
) => {
  const open = new Map<string, { people: Set<number>; size: number }>();
  for (const row of rows) {
    if ('settled' === moneyDirection(row.cents)) {
      continue;
    }
    const entry = open.get(row.currency) ?? { people: new Set<number>(), size: 0 };
    entry.people.add(row.friendId);
    entry.size += Math.abs(row.cents);
    open.set(row.currency, entry);
  }
  if (open.has(mainCurrency) || 0 === open.size) {
    return mainCurrency;
  }
  const [best] = [...open.entries()].sort(
    ([codeA, a], [codeB, b]) =>
      b.people.size - a.people.size || b.size - a.size || codeA.localeCompare(codeB),
  );
  return best ? best[0] : mainCurrency;
};

/** True when every currency is under a cent: the only time the stamp shows. */
export const isAllSquare = (balances: readonly CurrencyBalance[]) =>
  balances.every((balance) => 'settled' === moneyDirection(balance.cents));

/** Owner rule: on a friend's screen, settling leads when you owe them in any currency. */
export const friendPrimaryAction = (balances: readonly CurrencyBalance[]): 'settle' | 'add' =>
  balances.some((balance) => 'owe' === moneyDirection(balance.cents)) ? 'settle' : 'add';

/**
 * One entry per friend with every currency they share with you: the main currency first, then the
 * others by code. Friends with the largest main-currency balance first; all-zero friends last.
 */
export const friendBalanceList = <F extends { id: number }>(
  rows: readonly { friendId: number; currency: string; amount: number; friend: F }[],
  mainCurrency: string,
) => {
  const byFriend = new Map<number, { friend: F; balances: CurrencyBalance[] }>();
  for (const row of rows) {
    const entry = byFriend.get(row.friendId) ?? { friend: row.friend, balances: [] };
    entry.balances.push({ currency: row.currency, cents: row.amount });
    byFriend.set(row.friendId, entry);
  }
  const weight = (balances: CurrencyBalance[]) =>
    balances.reduce(
      (max, balance) =>
        Math.max(max, Math.abs(balance.cents) * (balance.currency === mainCurrency ? 1e6 : 1)),
      0,
    );
  return [...byFriend.values()]
    .map((entry) => ({
      ...entry,
      balances: entry.balances.sort((a, b) =>
        a.currency === mainCurrency ? -1 : b.currency === mainCurrency ? 1 : a.currency.localeCompare(b.currency),
      ),
    }))
    .sort((a, b) => weight(b.balances) - weight(a.balances));
};

/** Record<currency, cents> as the groups query returns it, as a list. */
export const toCurrencyBalances = (balances: Record<string, number>): CurrencyBalance[] =>
  Object.entries(balances).map(([currency, cents]) => ({ currency, cents }));

/** The groups list: groups with something open first, all-square groups in their own section. */
export const groupListSections = <G extends { balances: Record<string, number> }>(groups: readonly G[]) => ({
  open: groups.filter((group) => !isAllSquare(toCurrencyBalances(group.balances))),
  square: groups.filter((group) => isAllSquare(toCurrencyBalances(group.balances))),
});

/**
 * The Marsupio card: each member's balance in the group, per currency (summing the pair rows the
 * group balance table stores per member). You first, then the largest balances; zeros dropped.
 */
export const pouchRows = (
  groupBalances: readonly { userId: number; currency: string; amount: number }[],
  memberIds: readonly number[],
  youId: number,
) => {
  const sums = new Map<number, Map<string, number>>();
  for (const row of groupBalances) {
    const byCurrency = sums.get(row.userId) ?? new Map<string, number>();
    byCurrency.set(row.currency, (byCurrency.get(row.currency) ?? 0) + row.amount);
    sums.set(row.userId, byCurrency);
  }
  const rows = memberIds.map((userId) => ({
    userId,
    balances: [...(sums.get(userId) ?? new Map<string, number>()).entries()]
      .filter(([, cents]) => !isAllSquare([{ currency: '', cents }]))
      .map(([currency, cents]) => ({ currency, cents })),
  }));
  const size = (balances: CurrencyBalance[]) =>
    balances.reduce((max, balance) => Math.max(max, Math.abs(balance.cents)), 0);
  return [
    ...rows.filter((row) => row.userId === youId),
    ...rows.filter((row) => row.userId !== youId).sort((a, b) => size(b.balances) - size(a.balances)),
  ];
};

/** The SALDATO stamp: only for a group that had expenses and where everyone is square. */
export const showStamp = <R extends { balances: readonly CurrencyBalance[] }>(
  rows: readonly R[],
  expenseCount: number,
) => 0 < expenseCount && rows.every((row) => isAllSquare(row.balances));
