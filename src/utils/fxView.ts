/**
 * How converted expenses read: what was paid, what it became, the rate and where it came from.
 */
import { formatRate } from '~/utils/fx';

type Money = (cents: number, currency: string) => string;

export type ConvertedFields = {
  amount: number;
  currency: string;
  originalAmount: number | null;
  originalCurrency: string | null;
  fxRate: string | null;
  fxRateDate: Date | null;
  fxRateSource: 'ECB' | 'MANUAL' | null;
  fxRateSetById: number | null;
  fxRateSetBy?: { name: string | null; email: string | null } | null;
};

/** Whether it was paid in another currency and converted when saved. */
export const isConverted = (
  expense: ConvertedFields,
): expense is ConvertedFields & {
  originalAmount: number;
  originalCurrency: string;
  fxRate: string;
} => null !== expense.originalAmount && !!expense.originalCurrency && !!expense.fxRate;

/** A stored calendar day, YYYY-MM-DD. */
export const dayOf = (date: Date) => date.toISOString().slice(0, 10);

/** "Fri 11 Dec" / "ven 11 dic" for a calendar day. */
export const formatFxDay = (day: string, lang: string) =>
  new Intl.DateTimeFormat(lang, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(`${day}T12:00:00.000Z`));

/** "£36.00 → €42.12 · £1 = €1.1700 · Fri 11 Dec", or null when it wasn't converted. */
export const fxRecordLine = (expense: ConvertedFields, lang: string, money: Money) => {
  if (!isConverted(expense)) {
    return null;
  }
  const parts = [
    `${money(expense.originalAmount, expense.originalCurrency)} → ${money(expense.amount, expense.currency)}`,
    formatRate(expense.fxRate, expense.originalCurrency, expense.currency, lang),
  ];
  if (expense.fxRateDate) {
    parts.push(formatFxDay(dayOf(expense.fxRateDate), lang));
  }
  return parts.join(' · ');
};

/** A group's balances: in the currency it settles in, and the ones left from before. */
export const splitFromBefore = <T extends { currency: string }>(
  rows: T[],
  groupCurrency: string,
) => ({
  main: rows.filter((row) => row.currency === groupCurrency),
  fromBefore: rows.filter((row) => row.currency !== groupCurrency),
});

/** The activity line of an expense whose rate was typed by hand, or null. */
export const fxActivityLine = (expense: ConvertedFields, userId: number, money: Money) => {
  if (!isConverted(expense) || 'MANUAL' !== expense.fxRateSource) {
    return null;
  }
  const values = {
    orig: money(expense.originalAmount, expense.originalCurrency),
    conv: money(expense.amount, expense.currency),
  };
  return expense.fxRateSetById === userId
    ? { key: 'app.fx.activity.lineYou' as const, values }
    : {
        key: 'app.fx.activity.line' as const,
        values: {
          ...values,
          name: expense.fxRateSetBy?.name ?? expense.fxRateSetBy?.email ?? '',
        },
      };
};

/** Paying in another currency is offered only on a balance in the group's own currency. */
export const canPayInOtherCurrency = (rowCurrency: string, groupCurrency: string) =>
  rowCurrency === groupCurrency;

/** Whether a payment (converted) settles what is owed, or how much is left. */
export const settleOutcome = (
  convertedCents: number,
  owedCents: number,
): { kind: 'settles' } | { kind: 'leaves'; cents: number } =>
  convertedCents >= owedCents
    ? { kind: 'settles' }
    : { kind: 'leaves', cents: owedCents - convertedCents };

/** Everyone in the group is settled up, in every currency. */
export const isGroupSettled = (balances: readonly { amount: number }[]) =>
  balances.every((balance) => 0 === balance.amount);
