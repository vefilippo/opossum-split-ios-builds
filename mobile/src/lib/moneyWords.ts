import { moneyDirection } from '~/utils/appMoney';

/** How an amount is read, as the website's Money component: about you, a sum of yours, or someone else. */
export type MoneyWordKind = 'you' | 'you-total' | 'other';

const WORDS: Record<MoneyWordKind, { owed: string; owe: string }> = {
  you: { owed: 'web.money.owes_you', owe: 'web.money.you_owe' },
  'you-total': { owed: 'web.money.youre_owed', owe: 'web.money.you_owe' },
  other: { owed: 'web.money.gets_back', owe: 'web.money.owes' },
};

/**
 * The word under or after an amount ("Luca owes you", "you're owed", "settled"), as a translation
 * key and its values. `name` only applies to `you`: the one other person involved.
 */
export const moneyWord = (
  cents: number,
  kind: MoneyWordKind,
  name?: string,
): { key: string; values?: Record<string, string> } => {
  const direction = moneyDirection(cents);
  if ('settled' === direction) {
    return { key: 'web.money.settled' };
  }
  if ('you' === kind && name) {
    return {
      key: 'owed' === direction ? 'web.money.owes_you_named' : 'web.money.you_owe_named',
      values: { name },
    };
  }
  return { key: WORDS[kind][direction] };
};
