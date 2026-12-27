import { type SplitType } from '@prisma/client';

import { previewOutcome } from '~/utils/expenseOutcome';
import { convertSplit } from '~/utils/fx';
import { toFixedNumber, toInteger } from '~/utils/numbers';

/**
 * The website's "Per te / For you" line under the add-expense form (AddExpensePage's ForYouLine),
 * as data: what this expense means for you, converted at the rate when paid in another currency.
 */
export type ForYouView =
  | { kind: 'type_amount' }
  | { kind: 'no_rate' }
  | { kind: 'not_involved' }
  | { kind: 'own_share' }
  | { kind: 'money'; cents: number; currency: string };

export const forYouView = (input: {
  /** Major units, as the form keeps it. */
  amount: number;
  /** `'1'` in the same currency; null while the rate is unknown. */
  rate: string | null;
  target: string;
  currency: string;
  splitType: SplitType;
  paidById?: number;
  participants: readonly { id: number; amount?: number }[];
  currentUserId: number;
}): ForYouView => {
  if (!input.amount) {
    return { kind: 'type_amount' };
  }
  if (null === input.rate) {
    return { kind: 'no_rate' };
  }
  const converting = '1' !== input.rate && undefined !== input.paidById;
  const shown = converting
    ? convertSplit({
        total: toInteger(input.amount),
        rate: input.rate,
        splitType: input.splitType,
        paidBy: input.paidById!,
        participants: input.participants.map((p) => ({
          userId: p.id,
          amount: toInteger(p.amount ?? 0),
        })),
      }).participants.map((row, index) => ({
        ...input.participants[index]!,
        amount: toFixedNumber(row.amount),
      }))
    : input.participants;
  const outcome = previewOutcome(input.paidById, shown, input.currentUserId);
  if ('not_involved' === outcome.kind) {
    return { kind: 'not_involved' };
  }
  if ('settled' === outcome.kind) {
    return { kind: 'own_share' };
  }
  return {
    kind: 'money',
    cents: outcome.cents,
    currency: '1' === input.rate ? input.currency : input.target,
  };
};
