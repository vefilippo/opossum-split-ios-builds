/**
 * Money on the server is an integer number of cents (the currency's minor unit), typed `number`.
 * Never do float math on amounts: keep cents end to end and use these helpers, which wrap the web's
 * ../src/utils/numbers.ts so both apps format and parse the same way.
 */
import i18next from 'i18next';

import { CURRENCIES } from '~/lib/currency';
import { formatAppMoney } from '~/utils/appMoney';
import { isAmountWithinLimit, toInteger } from '~/utils/numbers';

export type Currency = (typeof CURRENCIES)[number];

export const getCurrency = (code: string): Currency | undefined => {
  const upper = code.toUpperCase();
  return CURRENCIES.find((currency) => upper === currency.code);
};

/** The app's language, for formatting (i18next's current language; English before it loads). */
const appLocale = () => i18next.language || 'en';

/**
 * `formatMoney(2350, 'EUR')` → "23,50 €" in Italian, "€23.50" in English: the web's format
 * (`formatAppMoney`). Drops the sign. A code `Intl` doesn't know reads "ZZZ 10.00".
 */
export const formatMoney = (cents: number, currency: string, locale: string = appLocale()) =>
  formatAppMoney(cents, currency.toUpperCase(), locale);

/** Like `formatMoney`, but keeps the minus sign (U+2212) of negative amounts. */
export const formatSignedMoney = (cents: number, currency: string, locale: string = appLocale()) =>
  formatAppMoney(cents, currency.toUpperCase(), locale, { keepMinus: true });

/**
 * Parses what the user typed (e.g. `12.5` or `12,50`) into cents. Returns `null` for anything that
 * isn't a positive amount the server can store.
 */
export const parseMoneyInput = (text: string): number | null => {
  const normalized = text.trim().replace(/\s/g, '').replace(',', '.');

  if (!/^\d*\.?\d{0,2}$/.test(normalized) || '' === normalized || '.' === normalized) {
    return null;
  }

  const value = Number(normalized);

  if (!Number.isFinite(value) || 0 >= value || !isAmountWithinLimit(value)) {
    return null;
  }

  return toInteger(value);
};
