import { SplitType } from '@prisma/client';
import { type TFunction } from 'i18next';

import { isLateEntry } from '~/utils/activityFeed';

import { type ActivityEntry } from './ActivityItem';
import { activityFxLine } from './activityFx';

type Person = { name: string | null; email: string | null } | null | undefined;

/** "Luca" for Luca Bianchi; the email's local part when there is no name. */
const firstName = (person: Person) =>
  (person?.name ?? person?.email?.split('@')[0] ?? '').split(' ')[0] ?? '';

export type ActivityRight =
  | { type: 'plain'; cents: number; currency: string }
  | { type: 'deleted' }
  | { type: 'notInvolved' }
  | { type: 'money'; cents: number; currency: string; kind: 'you' | 'you-total'; name?: string };

export interface ActivityFormat {
  money: (cents: number, currency: string, keepMinus?: boolean) => string;
  date: (date: Date) => string;
}

/**
 * One Activity row, worded branch by branch as the website's ActivityRow
 * (src/pages/activity.tsx): a payment, a deleted expense, or an expense with who paid, where,
 * "added on …" when it was entered late, and a rate typed by hand.
 */
export const activityRow = (
  entry: ActivityEntry,
  userId: number,
  t: TFunction,
  fmt: ActivityFormat,
): { title: string; meta: string; right: ActivityRight } => {
  const { expense } = entry;
  const tr = (key: string, values?: Record<string, unknown>) =>
    String(t(key as never, values as never));
  const where = expense.group?.name ?? tr('web.activity.outside');
  const others = expense.expenseParticipants.filter((p) => p.userId !== userId);

  if (SplitType.SETTLEMENT === expense.splitType) {
    const other = expense.paidBy === userId ? others[0]?.user : expense.paidByUser;
    return {
      title:
        expense.paidBy === userId
          ? tr('web.activity.you_paid_person', { name: firstName(other) })
          : tr('web.activity.paid_you', { name: firstName(other) }),
      meta: `${tr('web.activity.payment')} · ${where}`,
      right: { type: 'plain', cents: expense.amount, currency: expense.currency },
    };
  }

  if (expense.deletedBy) {
    const date = fmt.date(expense.deletedAt ?? expense.updatedAt);
    const who =
      expense.deletedBy === userId
        ? tr('web.activity.you_deleted', { date })
        : tr('web.activity.deleted_by', { name: firstName(expense.deletedByUser), date });
    return { title: expense.name, meta: `${who} · ${where}`, right: { type: 'deleted' } };
  }

  const money = (cents: number, keepMinus = false) => fmt.money(cents, expense.currency, keepMinus);
  const paid =
    0 > expense.amount
      ? tr('web.activity.refund_meta', { amount: money(expense.amount, true) })
      : 1 < (expense.payers?.length ?? 0)
        ? tr('web.activity.several_paid', { amount: money(expense.amount) })
        : expense.paidBy === userId
          ? tr('web.activity.you_paid', { amount: money(expense.amount) })
          : tr('web.activity.paid', {
              name: firstName(expense.paidByUser),
              amount: money(expense.amount),
            });
  const late = isLateEntry(expense.expenseDate, expense.createdAt)
    ? ` · ${tr('web.activity.added_late', { date: fmt.date(expense.createdAt) })}`
    : '';
  const fx = activityFxLine(expense, userId, (cents, currency) => fmt.money(cents, currency));
  const meta = `${paid} · ${where}${late}${fx ? ` · ${tr(fx.key, fx.values)}` : ''}`;

  // Name the other person when only one is involved; "you're owed" when several owe you
  const single =
    expense.paidBy !== userId ? expense.paidByUser : 1 === others.length ? others[0]?.user : null;
  const right: ActivityRight =
    0 === entry.amount
      ? { type: 'notInvolved' }
      : single
        ? {
            type: 'money',
            cents: entry.amount,
            currency: expense.currency,
            kind: 'you',
            name: firstName(single),
          }
        : { type: 'money', cents: entry.amount, currency: expense.currency, kind: 'you-total' };

  return { title: expense.name, meta, right };
};
