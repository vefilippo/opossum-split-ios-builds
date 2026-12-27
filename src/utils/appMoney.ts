/**
 * How the signed-in app writes money: the UI language's own format (`it` 23,50 €, `en` €23.50),
 * with a plus or a real minus (U+2212) when the amount has a direction. Amounts are integer cents,
 * as the queries return them. Nothing is ever converted between currencies.
 */

export type MoneyDirection = 'owed' | 'owe' | 'settled';

const formatter = (locale: string, currency: string) => {
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency });
  } catch (error) {
    if (error instanceof RangeError && /currency/i.test(error.message)) {
      throw error;
    }
    return new Intl.NumberFormat('en', { style: 'currency', currency });
  }
};

export const formatAppMoney = (
  cents: number,
  currency: string,
  locale: string,
  { sign = false, keepMinus = false }: { sign?: boolean; keepMinus?: boolean } = {},
): string => {
  const value = Math.abs(cents) / 100;
  let text: string;
  try {
    text = formatter(locale, currency).format(value);
  } catch {
    text = `${currency} ${value.toFixed(2)}`;
  }
  if (!sign || 'settled' === moneyDirection(cents)) {
    // A refund keeps its minus even where amounts carry no direction.
    return keepMinus && 'owe' === moneyDirection(cents) ? `−${text}` : text;
  }
  return `${0 < cents ? '+' : '−'}${text}`;
};

/** Less than a cent either way counts as settled. */
export const moneyDirection = (cents: number): MoneyDirection =>
  1 > Math.abs(cents) ? 'settled' : 0 < cents ? 'owed' : 'owe';
