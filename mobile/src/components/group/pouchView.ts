import { type CurrencyBalance, pouchRows, showStamp } from '~/utils/balanceSummary';
import { splitFromBefore } from '~/utils/fxView';

/**
 * The group's Marsupio card, as the website builds it (src/pages/groups/[groupId].tsx, PouchCard):
 * your part in the group's currency, money left from before in other currencies apart, every
 * other member's balance, and whether everyone is square (the stamp).
 */
export const pouchView = (input: {
  groupBalances: readonly { userId: number; currency: string; amount: number }[];
  memberIds: readonly number[];
  youId: number;
  defaultCurrency: string;
  expenseCount: number;
}): {
  square: boolean;
  yours: CurrencyBalance[];
  fromBefore: CurrencyBalance[];
  others: { userId: number; balances: CurrencyBalance[] }[];
} => {
  const rows = pouchRows(input.groupBalances, input.memberIds, input.youId);
  const mine = rows.find((row) => row.userId === input.youId)?.balances ?? [];
  const { main, fromBefore } = splitFromBefore(mine, input.defaultCurrency);
  return {
    square: showStamp(rows, input.expenseCount),
    yours: main,
    fromBefore,
    others: rows.filter((row) => row.userId !== input.youId),
  };
};
