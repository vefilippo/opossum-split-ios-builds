/**
 * What the form shows before saving an expense in another currency (0.8): the calendar day whose
 * ECB rate applies, and everyone's share converted with the website's convertSplit. The server
 * converts again when saving; that figure is the one that counts.
 */
import { convertSplit } from '~/utils/fx';
import { toInteger } from '~/utils/numbers';

import { getExpenseToSave, type useAddExpenseStore } from '@/store/addExpenseStore';

type AddExpenseState = ReturnType<typeof useAddExpenseStore.getState>;

/** The expense's calendar day where the person is, YYYY-MM-DD (today when it has no date). */
export const fxDayOf = (expenseDate: Date | undefined, now: Date = new Date()): string => {
  const date = expenseDate ?? now;
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

/** Each person's share in the currency it settles in, in hundredths; null without a rate. */
export const previewShares = (
  state: AddExpenseState,
  rate: string | null,
): Map<number, number> | null => {
  if (!rate || !state.paidBy) {
    return null;
  }
  let toSave: ReturnType<typeof getExpenseToSave>;
  try {
    toSave = getExpenseToSave(state);
  } catch {
    return null;
  }
  const cents = (list: { userId: number; amount: number }[]) =>
    list.map((entry) => ({ userId: entry.userId, amount: toInteger(entry.amount) }));
  const typedPayers = toSave.payers ? cents(toSave.payers) : undefined;
  const converted = convertSplit({
    total: toInteger(state.amount),
    rate,
    splitType: state.splitType,
    paidBy: toSave.paidBy,
    participants: cents(toSave.participants),
    payers: typedPayers,
  });
  const paid = new Map(
    (converted.payers ?? [{ userId: toSave.paidBy, amount: converted.total }]).map((payer) => [
      payer.userId,
      payer.amount,
    ]),
  );
  // Net is what they paid minus their share: the share is what's left
  return new Map(
    converted.participants.map((participant) => [
      participant.userId,
      (paid.get(participant.userId) ?? 0) - participant.amount,
    ]),
  );
};
