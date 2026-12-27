/**
 * The amount fields, on the website and in the app: the form keeps the typed text with a point
 * (`64.5`) and gets `Number(text)`; the field shows it with the separator of the person's language
 * (`64,5` in Italian). A leading minus makes a refund.
 */

/**
 * Cleans typed text: digits, one decimal point (a comma becomes a point), at most 2 decimals and an
 * optional leading minus. Anything else is dropped.
 */
export const sanitizeAmountInput = (text: string) => cleanDecimal(text, 2);

/** Like `sanitizeAmountInput` with any number of decimals: percentages and shares. */
export const cleanDecimalInput = (text: string) => cleanDecimal(text, Infinity);

const cleanDecimal = (text: string, maxDecimals: number) => {
  const isNegative = text.trim().startsWith('-');
  const unsigned = text.replace(/,/g, '.').replace(/[^\d.]/g, '');
  const [whole = '', ...rest] = unsigned.split('.');
  const cleaned = rest.length ? `${whole}.${rest.join('').slice(0, maxDecimals)}` : whole;

  return `${isNegative ? '-' : ''}${cleaned}`;
};

const separators = new Map<string, string>();

/** The decimal separator of a language: `,` for `it`, `.` for `en` (also when it's unknown). */
export const decimalSeparator = (lang: string) => {
  const known = separators.get(lang);
  if (undefined !== known) {
    return known;
  }
  let separator = '.';
  try {
    // formatToParts also works in the phone app's Intl (Hermes), like formatRate in fx.ts
    separator =
      new Intl.NumberFormat(lang || 'en').formatToParts(1.5).find((part) => 'decimal' === part.type)
        ?.value ?? '.';
  } catch {
    // An unknown language tag: keep the point
  }
  separators.set(lang, separator);
  return separator;
};

/** The field's text for a kept amount (`64.5` → `64,5` in Italian). Never groups thousands. */
export const showAmountInput = (text: string | null | undefined, lang: string) =>
  (text ?? '').replace('.', decimalSeparator(lang));

/** The amount in major units, 0 while the text isn't a number yet (e.g. `-` or `.`). */
export const parseAmountInput = (text: string) => Number(text) || 0;

/** Flips a refund to an expense and back. The decimal pad on iOS has no minus key. */
export const toggleAmountSign = (text: string) =>
  text.startsWith('-') ? text.slice(1) : `-${text}`;
