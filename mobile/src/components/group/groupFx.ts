/**
 * A group in one currency (0.8): what an expense row says, and the group's balances split into
 * those in its currency and those left from before, as the website's group page does.
 */
import { type ConvertedFields, isConverted, splitFromBefore } from '~/utils/fxView';

type Money = (cents: number, currency: string) => string;

/** "36,00 £ (42,12 €)" for an expense paid in another currency, else just its amount. */
export const rowAmountLabel = (
  expense: Pick<
    ConvertedFields,
    'amount' | 'currency' | 'originalAmount' | 'originalCurrency' | 'fxRate'
  > &
    Partial<ConvertedFields>,
  money: Money,
): string =>
  isConverted(expense as ConvertedFields)
    ? `${money(expense.originalAmount!, expense.originalCurrency!)} (${money(expense.amount, expense.currency)})`
    : money(expense.amount, expense.currency);

/** Balances in the group's currency, and those from before it had one (never converted). */
export const groupBalanceParts = <T extends { currency: string }>(
  rows: T[],
  groupCurrency: string | null | undefined,
): { main: T[]; fromBefore: T[] } =>
  groupCurrency ? splitFromBefore(rows, groupCurrency) : { main: rows, fromBefore: [] };

/**
 * The currencies of your own balances from before the group had one currency, for the box's
 * title (website: one line per currency of yours, in words). Others' balances don't count.
 */
export const yourFromBeforeCurrencies = (
  rows: readonly { userId: number; currency: string; amount: number }[],
  userId: number,
) => [
  ...new Set(
    rows
      .filter((row) => row.userId === userId && 1 <= Math.abs(row.amount))
      .map((row) => row.currency),
  ),
];

/** Your rows only: the "from before" box under the pouch, which already lists everyone else. */
export const yourRows = <T extends { userId: number }>(rows: readonly T[], userId: number) =>
  rows.filter((row) => row.userId === userId);
