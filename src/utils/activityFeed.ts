/**
 * Activity is grouped under the reader's own calendar days, like the rest of the app shows dates:
 * expense dates are stored as the picker's local midnight, as `new Date()` when no date was picked,
 * or as local noon for settle-ups. The server pages by expense date; within one day the newest
 * entry comes first.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

const pad = (value: number) => String(value).padStart(2, '0');

/** YYYY-MM-DD of the local calendar day. */
const localDayKey = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const startOfLocalDay = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate());

export type ActivityDay<T> = { key: string; label: 'today' | 'yesterday' | Date; items: T[] };

export const activityDays = <T extends { expense: { expenseDate: Date; createdAt: Date } }>(
  items: T[],
  today: Date,
): ActivityDay<T>[] => {
  const todayStart = startOfLocalDay(today);
  const todayKey = localDayKey(todayStart);
  const yesterday = new Date(
    todayStart.getFullYear(),
    todayStart.getMonth(),
    todayStart.getDate() - 1,
  );
  const yesterdayKey = localDayKey(yesterday);

  const days: ActivityDay<T>[] = [];
  const byKey = new Map<string, ActivityDay<T>>();
  for (const entry of items) {
    const key = localDayKey(entry.expense.expenseDate);
    let day = byKey.get(key);
    if (!day) {
      const label =
        todayKey === key
          ? 'today'
          : yesterdayKey === key
            ? 'yesterday'
            : startOfLocalDay(entry.expense.expenseDate);
      day = { key, label, items: [] };
      byKey.set(key, day);
      days.push(day);
    }
    day.items.push(entry);
  }
  for (const day of days) {
    day.items.sort((a, b) => b.expense.createdAt.getTime() - a.expense.createdAt.getTime());
  }
  return days;
};

/** Entered more than a day after the end of the expense's own (local) day ("aggiunta il 12 dic"). */
export const isLateEntry = (expenseDate: Date, createdAt: Date) => {
  const start = startOfLocalDay(expenseDate);
  const endOfDay = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1).getTime();
  return createdAt.getTime() > endOfDay + DAY_MS;
};

export type ActivityCursor = { expenseDate: Date; createdAt: Date; id: string };

export const encodeActivityCursor = ({ expenseDate, createdAt, id }: ActivityCursor) =>
  `${expenseDate.toISOString()}|${createdAt.toISOString()}|${id}`;

export const decodeActivityCursor = (cursor: string | null | undefined): ActivityCursor | null => {
  const [date, created, id] = (cursor ?? '').split('|');
  const expenseDate = new Date(date ?? '');
  const createdAt = new Date(created ?? '');
  if (!id || Number.isNaN(expenseDate.getTime()) || Number.isNaN(createdAt.getTime())) {
    return null;
  }
  return { expenseDate, createdAt, id };
};
