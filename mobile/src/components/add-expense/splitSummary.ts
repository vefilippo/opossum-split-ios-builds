import { SplitType } from '@prisma/client';

/** The parts of the add-expense row "Paid by you and split equally between 4 people" (B1 call 9). */
export type SplitSummary = {
  payer: { key: 'droid.split_you' } | { name: string } | { key: 'droid.split_several' };
  howKey:
    | 'droid.split_how_equal'
    | 'droid.split_how_exact'
    | 'droid.split_how_percent'
    | 'droid.split_how_shares'
    | 'droid.split_how_adjust';
  count: number;
};

const HOW: Record<SplitType, SplitSummary['howKey']> = {
  [SplitType.EQUAL]: 'droid.split_how_equal',
  [SplitType.EXACT]: 'droid.split_how_exact',
  [SplitType.PERCENTAGE]: 'droid.split_how_percent',
  [SplitType.SHARE]: 'droid.split_how_shares',
  [SplitType.ADJUSTMENT]: 'droid.split_how_adjust',
  // A payment is split exactly; the form shows no split row for it anyway
  [SplitType.SETTLEMENT]: 'droid.split_how_exact',
};

export const splitSummary = (input: {
  payerIsYou: boolean;
  payerName: string;
  severalPayers: boolean;
  splitType: SplitType;
  count: number;
}): SplitSummary => ({
  payer: input.severalPayers
    ? { key: 'droid.split_several' }
    : input.payerIsYou
      ? { key: 'droid.split_you' }
      : { name: input.payerName },
  howKey: HOW[input.splitType],
  count: input.count,
});
