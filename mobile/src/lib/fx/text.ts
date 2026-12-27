/**
 * Small wording helpers for conversions, as the website writes them (src/components/AddExpense/
 * FxBox.tsx): its app.fx.* keys live under fx.* in the app.
 */
import { CURRENCIES } from '~/lib/currency';

/** The website's 'app.fx.box.none.save' is the app's 'fx.box.none.save'. */
export const appFxKey = (key: string): string => key.replace(/^app\.fx\./, 'fx.');

/** "ven 11 dic" / "Fri 11 Dec" for a calendar day. */
export const formatFxDay = (day: string, lang: string) =>
  new Intl.DateTimeFormat(lang, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(`${day}T12:00:00.000Z`));

/** A currency inside a sentence: "euros", "sterline"; else its name. */
export const currencyInSentence = (
  code: string,
  translate: { exists: (key: string) => boolean; t: (key: string) => string },
) => {
  const key = `fx.currency.pl.${code}`;
  if (translate.exists(key)) {
    return translate.t(key);
  }
  return CURRENCIES.find((entry) => entry.code === code)?.name ?? code;
};

/** The currency's symbol ("£"), or its code. */
export const currencySymbol = (code: string) =>
  CURRENCIES.find((entry) => entry.code === code)?.symbol ?? code;

/** The currency's name, as the website's copy names it where it has one. */
export const currencyName = (
  code: string,
  translate: { exists: (key: string) => boolean; t: (key: string) => string },
) => {
  const key = `fx.currency.name.${code}`;
  return translate.exists(key)
    ? translate.t(key)
    : (CURRENCIES.find((entry) => entry.code === code)?.name ?? code);
};
