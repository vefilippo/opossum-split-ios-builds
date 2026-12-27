import { friendBalanceList, headlineCurrency, summarizeBalances } from '~/utils/balanceSummary';

/**
 * Everything the Balances tab shows, worked out as the website's src/pages/balances.tsx does:
 * the headline currency, the totals, one entry per friend, and who "Settle up" opens (the friend
 * you owe the most in the headline currency).
 */
export const balancesView = <F extends { id: number }>(
  rows: readonly { friendId: number; currency: string; amount: number; friend: F }[],
  userCurrency: string,
) => {
  const cents = rows.map((row) => ({
    friendId: row.friendId,
    currency: row.currency,
    cents: row.amount,
  }));
  const mainCurrency = headlineCurrency(cents, userCurrency);
  const summary = summarizeBalances(cents, mainCurrency);
  const people = friendBalanceList(rows, mainCurrency);
  const oweMost = people
    .flatMap((entry) =>
      entry.balances
        .filter((balance) => balance.currency === mainCurrency && balance.cents < 0)
        .map((balance) => ({ id: entry.friend.id, cents: balance.cents })),
    )
    .sort((a, b) => a.cents - b.cents)[0];

  return { mainCurrency, summary, people, oweMostId: oweMost?.id ?? null };
};
