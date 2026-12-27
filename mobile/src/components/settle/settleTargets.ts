/**
 * Who you can settle up with from the "Salda / Settle up" shortcut and the who-step (B1 call 25):
 * the people you owe in your main currency, biggest debt first.
 */
type Friend = { id: number; name: string | null; email: string | null; image?: string | null };

export type SettleTarget<F extends Friend = Friend> = { friendId: number; cents: number; friend: F };

export const settleTargets = <F extends Friend>(
  rows: readonly { friendId: number; currency: string; amount: number; friend: F }[],
  mainCurrency: string,
): SettleTarget<F>[] =>
  rows
    .filter((row) => row.currency === mainCurrency && 0 > row.amount)
    .map((row) => ({ friendId: row.friendId, cents: -row.amount, friend: row.friend }))
    .sort((a, b) => b.cents - a.cents);

/**
 * Where Balances goes when the "Salda" shortcut opened it: one person, straight to them; several,
 * the who-step (settle-up without a friend); nobody, stays on Balances.
 */
export const settleRouteFor = (targets: readonly { friendId: number }[]): string | null =>
  0 === targets.length
    ? null
    : 1 === targets.length
      ? `/settle-up?friendId=${targets[0]!.friendId}`
      : '/settle-up';
