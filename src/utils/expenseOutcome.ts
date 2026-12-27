import { moneyDirection } from './appMoney';
import { getNetForUser } from './expenseLabels';

export type ExpenseOutcome = { kind: 'owed' | 'owe' | 'not_involved' | 'settled'; cents: number };

/**
 * What an expense means for you, from the net the existing helpers compute (`getNetForUser`,
 * `getNetWithFriend` in ~/utils/expenseLabels): undefined = not in it.
 */
export const outcomeFromNet = (net: number | undefined): ExpenseOutcome => {
  if (undefined === net) {
    return { kind: 'not_involved', cents: 0 };
  }
  const direction = moneyDirection(net);
  return 'settled' === direction ? { kind: 'settled', cents: 0 } : { kind: direction, cents: net };
};

/**
 * The add-expense form's "Per te / For you" line. The form keeps amounts in major units (payer
 * positive, everyone else negative); this converts to cents and uses the same rule as saved
 * expenses: not involved when you are neither the payer nor in the split.
 */
export const previewOutcome = (
  paidById: number | undefined,
  participants: readonly { id: number; amount?: number }[],
  youId: number,
): ExpenseOutcome => {
  const you = participants.find((p) => p.id === youId);
  // Left out of the split (or not in it) while someone else pays: not involved.
  if (paidById !== youId && (!you || 1 > Math.abs(Math.round((you.amount ?? 0) * 100)))) {
    return outcomeFromNet(undefined);
  }
  return outcomeFromNet(Math.round((you?.amount ?? 0) * 100));
};

/**
 * What a saved expense means for you. A group member left out of the split is stored as a
 * participant with a zero share: that is "not involved", not "nobody owes anything".
 */
export const outcomeForUser = (
  expense: {
    paidBy: number;
    expenseParticipants: { userId: number; amount: number; paid?: number | null }[];
  },
  userId: number,
): ExpenseOutcome => {
  if (expense.paidBy !== userId) {
    const you = expense.expenseParticipants.find((p) => p.userId === userId);
    if (!you || (1 > Math.abs(you.amount) && !you.paid)) {
      return outcomeFromNet(undefined);
    }
  }
  return outcomeFromNet(getNetForUser(expense, userId));
};

/** Deleted expenses and expenses in archived groups can't be edited or deleted. */
export const expenseIsReadOnly = (expense: {
  deletedBy?: number | null;
  group?: { archivedAt: Date | null } | null;
}) => null != expense.deletedBy || !!expense.group?.archivedAt;
