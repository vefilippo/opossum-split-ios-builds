/**
 * An expense paid in another currency (0.8 call 22), as the website's expense page shows it:
 * what was paid, what it became, the rate, and where the rate came from.
 */
import { formatRate } from '~/utils/fx';
import { type ConvertedFields, dayOf, formatFxDay, isConverted } from '~/utils/fxView';

type Money = (cents: number, currency: string) => string;

export type ExpenseFxRows = {
  paid: string;
  converted: string;
  rate: string;
  source:
    | { key: 'fx.expense.src.ecb'; values: { date: string } }
    | { key: 'fx.expense.src.ecbLast'; values: { date: string; exp: string } }
    | { key: 'fx.expense.src.hand'; values: { name: string } }
    | { key: 'fx.expense.src.handYou'; values: Record<string, never> };
  /** The calendar day of the rate, for the ECB rate that day next to a rate typed by hand. */
  rateDay: string;
};

export const expenseFxRows = (
  expense: ConvertedFields & { expenseDate: Date },
  userId: number,
  lang: string,
  money: Money,
): ExpenseFxRows | null => {
  if (!isConverted(expense)) {
    return null;
  }
  const expenseDay = dayOf(expense.expenseDate);
  const rateDay = expense.fxRateDate ? dayOf(expense.fxRateDate) : expenseDay;
  const source: ExpenseFxRows['source'] =
    'MANUAL' === expense.fxRateSource
      ? expense.fxRateSetById === userId
        ? { key: 'fx.expense.src.handYou', values: {} }
        : {
            key: 'fx.expense.src.hand',
            values: { name: expense.fxRateSetBy?.name ?? expense.fxRateSetBy?.email ?? '' },
          }
      : rateDay < expenseDay
        ? {
            key: 'fx.expense.src.ecbLast',
            values: { date: formatFxDay(rateDay, lang), exp: formatFxDay(expenseDay, lang) },
          }
        : { key: 'fx.expense.src.ecb', values: { date: formatFxDay(rateDay, lang) } };
  return {
    paid: money(expense.originalAmount, expense.originalCurrency),
    converted: money(expense.amount, expense.currency),
    rate: formatRate(expense.fxRate, expense.originalCurrency, expense.currency, lang),
    source,
    rateDay,
  };
};
