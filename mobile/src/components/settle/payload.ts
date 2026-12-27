/**
 * What recording a payment sends to `group.addOrEditExpense` and `user.addOrEditExpense`, pinned by
 * tests: the same as the website's `buildSettleUpPayment` (../src/utils/settleUp.ts).
 */
import { normaliseRateInput } from '~/utils/fx';
import { type FxStatus, fxSaveBlocker } from '~/utils/fxStatus';
import { canPayInOtherCurrency } from '~/utils/fxView';

import { convertsLater } from '@/components/add-expense/rateLater';
import { formatMoney } from '@/lib/money';

type PaymentArgs = {
  currency: string;
  value: number;
  currentUserId: number;
  friendId: number;
  isCurrentUserPaying: boolean;
  /** Always sent: without it the server would date the payment when it arrives. */
  expenseDate: Date;
};

/** A payment outside groups, or of all balances with a friend. Never converted. */
export const buildPersonalSettleRequest = (args: PaymentArgs) => ({
  name: 'Settle up',
  currency: args.currency,
  amount: args.value,
  splitType: 'SETTLEMENT' as const,
  participants: [
    { userId: args.currentUserId, amount: args.isCurrentUserPaying ? args.value : -args.value },
    { userId: args.friendId, amount: args.isCurrentUserPaying ? -args.value : args.value },
  ],
  paidBy: args.isCurrentUserPaying ? args.currentUserId : args.friendId,
  category: 'general',
  expenseDate: args.expenseDate,
});

/** A rate typed by hand, or undefined when the field is empty. */
const typedRate = (manualRate: string | null) =>
  manualRate?.trim() ? normaliseRateInput(manualRate) : undefined;

export const buildGroupSettleRequest = ({
  groupId,
  fx,
  ...payment
}: PaymentArgs & {
  groupId: number;
  /**
   * Paid in another currency than the balance (0.8 call 5): the day it was recorded, any typed
   * rate, and the currency that rate converts into, so it is never applied to another one.
   */
  fx?: { day: string; manualRate: string | null; target: string } | null;
}) => {
  const rate = fx ? typedRate(fx.manualRate) : undefined;
  return {
    groupId,
    ...buildPersonalSettleRequest(payment),
    ...(fx ? { fx: { day: fx.day, ...(rate ? { rate, target: fx.target } : {}) } } : {}),
  };
};

/**
 * Why a payment in another currency can't be saved yet, or null. When the rate can't be asked
 * for now (`isRateLater`) it needs none: the server converts it when it is sent. A currency the ECB doesn't cover still needs one by hand.
 */
export const settleFxBlocker = (status: FxStatus, isRateLater: boolean) => {
  if (status.converting && status.invalid) {
    return 'app.fx.box.fail.save';
  }
  return convertsLater(status, { isRateLater, isEdit: false }) ? null : fxSaveBlocker(status);
};

/**
 * The currency a payment is made in: the one picked, but only on a balance in the group's own
 * currency; a balance from before is paid in its own currency, never converted (0.8 Q8).
 */
export const settleCurrencyChoice = (
  rowCurrency: string,
  groupCurrency: string,
  picked: string | undefined,
) => (canPayInOtherCurrency(rowCurrency, groupCurrency) ? (picked ?? rowCurrency) : rowCurrency);

/** The two amounts of "Record £31.04 (€36.32)" when paying in another currency (B1 call 13). */
export const settleFxAmounts = (
  typedCents: number,
  paidIn: string,
  convertedCents: number,
  rowCurrency: string,
  locale: string,
) => ({
  orig: formatMoney(typedCents, paidIn, locale),
  conv: formatMoney(convertedCents, rowCurrency, locale),
});
/** The approved button text (0.8 copy, app.fx.settle.record); other languages use English. */
const RECORD: Record<string, string> = { en: 'Record {amount}', it: 'Registra {amount}' };

/** "Registra 23,50 €": the settle-up button repeats the amount (call 13). */
export const settleButtonLabel = (cents: number, currency: string, locale: string) =>
  (RECORD[locale.slice(0, 2)] ?? RECORD.en!).replace(
    '{amount}',
    formatMoney(cents, currency, locale),
  );

/**
 * "This settles what you owe Giulia" / "€… still to settle": written for the one paying, so shown
 * only when you pay, in another currency, an amount (0.8 call 5, as the website).
 */
export const showsSettleOutcome = (args: {
  isCurrentUserPaying: boolean;
  converting: boolean;
  typedCents: number;
}) => args.isCurrentUserPaying && args.converting && 0 !== args.typedCents;
