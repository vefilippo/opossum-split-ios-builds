import { getNetForUser } from '~/utils/expenseLabels';

/**
 * "Esporta le spese / Export expenses" in a group (B1 call 15): one line per expense, oldest
 * first. An expense paid in another currency also has the amount in the group's currency and the
 * rate. "For you" is what it moves for you, as on the add-expense form (empty when you're not in it).
 */
type CsvExpense = {
  name: string;
  category: string;
  amount: number;
  currency: string;
  originalAmount?: number | null;
  originalCurrency?: string | null;
  fxRate?: string | { toString(): string } | null;
  expenseDate: Date | string;
  paidBy: number;
  paidByUser: { name: string | null; email: string | null };
  expenseParticipants: { userId: number; amount: number }[];
};

const cents = (value: number) => (value / 100).toFixed(2);

const quote = (cell: string) => (/[",\n\r]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell);

/**
 * Free text (descriptions and names come from other group members): a leading =, +, -, @, tab or
 * return would run as a formula in a spreadsheet, so it gets a ' in front first.
 */
const text = (cell: string) => quote(/^[=+\-@\t\r]/.test(cell) ? `'${cell}` : cell);

export const buildGroupExpensesCsv = (input: {
  expenses: readonly CsvExpense[];
  youId: number;
  groupCurrency: string;
  categoryOf: (key: string) => string;
}): string => {
  const header = [
    'Date',
    'Description',
    'Category',
    'Paid by',
    'Amount',
    'Currency',
    `Amount in ${input.groupCurrency}`,
    'Rate',
    'For you',
  ];
  const rows = [...input.expenses]
    .sort((a, b) => new Date(a.expenseDate).getTime() - new Date(b.expenseDate).getTime())
    .map((expense) => {
      const converted = null != expense.originalAmount && !!expense.originalCurrency;
      const net = getNetForUser(expense, input.youId);
      return [
        new Date(expense.expenseDate).toISOString().slice(0, 10),
        text(expense.name),
        text(input.categoryOf(expense.category)),
        text(expense.paidByUser.name ?? expense.paidByUser.email ?? ''),
        cents(converted ? expense.originalAmount! : expense.amount),
        // Currency codes and the rate come from the server as text: guarded like the rest
        text(converted ? expense.originalCurrency! : expense.currency),
        converted ? cents(expense.amount) : '',
        converted && expense.fxRate ? text(String(expense.fxRate)) : '',
        undefined === net || (0 === net && expense.paidBy !== input.youId) ? '' : cents(net),
      ];
    });
  return [header.map(quote), ...rows].map((row) => row.join(',')).join('\n');
};

/** "opossum-split-weekend-a-londra" (shareCsv adds .csv). */
export const groupCsvFileName = (groupName: string) =>
  `opossum-split-${groupName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}`;
