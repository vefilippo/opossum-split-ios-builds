/**
 * A payment as it goes through the outbox: its request, what the lists show about it, and what
 * settle up needs to open it again. One tap on Save is always one item, "all balances" included.
 */
import { parseDateInput, toDateInputValue } from '~/utils/dates';
import { toInteger } from '~/utils/numbers';

import { type NewItem, type OutboxItem, type RefusalCode } from '@/lib/offline/types';

import { buildGroupSettleRequest, buildPersonalSettleRequest } from './payload';

type Person = { id: number; name: string | null; email: string | null; image: string | null };

/** Everything about a payment, kept with it so it opens again even without its balance. */
export type PaymentDraft = {
  currentUserId: number;
  friend: Person;
  /** Null: outside groups, or all balances. */
  group: { id: number; name: string | null } | null;
  /** The group's currency when it was saved, if known. */
  groupCurrency: string | null;
  isCurrentUserPaying: boolean;
  /** The currency of the balance it settles. */
  rowCurrency: string;
  /** The currency it was paid in. */
  currency: string;
  value: number;
  /** Typed for `rowCurrency`. */
  manualRate: string | null;
  expenseDate: Date;
  /** The day it was first recorded, YYYY-MM-DD: its exchange rate is that day's, for good. */
  recordedDay: string;
};

export const toPerson = ({ id, name, email, image }: Person): Person => ({
  id,
  name,
  email,
  image,
});

export const paymentItem = (draft: PaymentDraft): NewItem => {
  const { friend, group, isCurrentUserPaying, currency, rowCurrency, manualRate } = draft;
  const payment = {
    currency,
    value: draft.value,
    currentUserId: draft.currentUserId,
    friendId: friend.id,
    isCurrentUserPaying,
    expenseDate: draft.expenseDate,
  };
  const converting = null !== group && currency !== rowCurrency;
  const fx = converting ? { day: draft.recordedDay, manualRate, target: rowCurrency } : null;
  const personName = friend.name ?? friend.email;

  return {
    kind: 'payment',
    request: group
      ? { route: 'group', input: buildGroupSettleRequest({ ...payment, groupId: group.id, fx }) }
      : { route: 'user', input: buildPersonalSettleRequest(payment) },
    summary: {
      title: 'Settle up',
      category: 'general',
      amountCents: toInteger(draft.value),
      currency,
      day: toDateInputValue(draft.expenseDate),
      groupId: group?.id ?? null,
      groupName: group?.name ?? null,
      personId: friend.id,
      personName,
      payerIsMe: isCurrentUserPaying,
      payerName: isCurrentUserPaying ? null : personName,
      splitType: 'SETTLEMENT',
      needsRate: converting && !manualRate?.trim(),
    },
    photo: null,
    draft,
  };
};

/**
 * When the payment was made: the day picked, else the moment of Save. `picked` is the date field's
 * value ('' for today). An edit that leaves the day alone keeps the moment it had.
 */
export const paymentDateOf = (picked: string, now: Date, edited?: PaymentDraft) =>
  edited && (picked || toDateInputValue(now)) === toDateInputValue(edited.expenseDate)
    ? edited.expenseDate
    : (parseDateInput(picked, now) ?? now);

/**
 * What an edited payment settles in, and whether it can be paid in another currency. The group's
 * currency may have changed since it was saved, or the old balance it paid may be gone.
 */
export const editedCurrency = (
  draft: PaymentDraft,
  groupCurrencyNow: string | undefined,
  refusal: RefusalCode | null,
) => {
  const groupCurrency = groupCurrencyNow ?? draft.groupCurrency;
  if (!draft.group || !groupCurrency) {
    return { rowCurrency: draft.rowCurrency, canPick: false };
  }
  const follows = draft.rowCurrency === draft.groupCurrency || 'currency_changed' === refusal;
  const rowCurrency = follows ? groupCurrency : draft.rowCurrency;
  return { rowCurrency, canPick: rowCurrency === groupCurrency };
};

/**
 * Payments with this person that the balance on show leaves out, or may (sent, no answer yet).
 * Refused ones too, or they'd be paid again and then fixed as well. All balances (null) include every group; in a group, a payment of all balances may settle it too.
 */
export const paymentsAlreadyWaiting = (
  items: OutboxItem[],
  personId: number,
  groupId: number | null,
) =>
  items.filter(
    ({ kind, summary }) =>
      'payment' === kind &&
      personId === summary.personId &&
      (null === groupId || null === summary.groupId || groupId === summary.groupId),
  );
