/**
 * Currency conversion maths, shared by the add form and the server.
 *
 * Amounts are integers of hundredths, in every currency, like everywhere else in the app. A rate
 * is a decimal string, "1 from = rate to", and all arithmetic is on exact BigInt fractions: a
 * conversion is rounded once, and splits are rebuilt from the rounded total so they still add up
 * to the cent.
 */
import { SplitType } from '@prisma/client';

import { CURRENCIES } from '~/lib/currency';
import { pow10 } from '~/utils/numbers';

type Fraction = { n: bigint; d: bigint };

const RATE_PATTERN = /^\d+(\.\d{1,10})?$/;

/** Currencies the ECB publishes daily rates for (used to tag the others "rate by hand"). */
export const ECB_CURRENCIES: readonly string[] = [
  'AUD',
  'BRL',
  'CAD',
  'CHF',
  'CNY',
  'CZK',
  'DKK',
  'EUR',
  'GBP',
  'HKD',
  'HUF',
  'IDR',
  'ILS',
  'INR',
  'ISK',
  'JPY',
  'KRW',
  'MXN',
  'MYR',
  'NOK',
  'NZD',
  'PHP',
  'PLN',
  'RON',
  'SEK',
  'SGD',
  'THB',
  'TRY',
  'USD',
  'ZAR',
];

const toFraction = (decimal: string): Fraction => {
  const [whole = '0', fraction = ''] = decimal.split('.');
  return { n: BigInt(`${whole}${fraction}`), d: pow10(fraction.length) };
};

const abs = (value: bigint) => (0n > value ? -value : value);

/** n / d rounded to an integer, halves away from zero. */
const roundHalfAway = (n: bigint, d: bigint): bigint => {
  const negative = 0n > n !== 0n > d;
  const q = (2n * abs(n) + abs(d)) / (2n * abs(d));
  return negative ? -q : q;
};

/** A positive fraction as a decimal string with at most `places` decimals, half up, no trailing zeros. */
const toDecimal = (value: Fraction, places: number): string => {
  const scaled = roundHalfAway(value.n * pow10(places), value.d);
  const digits = scaled.toString().padStart(places + 1, '0');
  const whole = digits.slice(0, digits.length - places);
  const fraction = digits.slice(digits.length - places).replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : whole;
};

/** A rate as typed or stored, normalised ("1.1700" → "1.17"), or null if it isn't one. */
export function parseRate(input: string): string | null {
  if (!RATE_PATTERN.test(input)) {
    return null;
  }
  const value = toFraction(input);
  if (0n === value.n) {
    return null;
  }
  return toDecimal(value, 10);
}

/**
 * The rate from one currency to another through the euro, from the ECB's "1 EUR = x" rates of
 * both: 1 from = eurTo / eurFrom to. Ten decimals, half up.
 */
export function crossRate(eurFrom: string, eurTo: string): string {
  const from = toFraction(eurFrom);
  const to = toFraction(eurTo);
  return toDecimal({ n: to.n * from.d, d: to.d * from.n }, 10);
}

/** Hundredths of one currency in hundredths of another, rounded once, halves away from zero. */
export function convertAmount(hundredths: number, rate: string): number {
  const value = toFraction(rate);
  return Number(roundHalfAway(BigInt(hundredths) * value.n, value.d));
}

/**
 * Splits `total` in proportion to `weights` by truncating, then hands out what is left one
 * hundredth at a time, in `priority` order (indexes), skipping zero weights.
 */
const allocate = (total: number, weights: number[], priority: number[]): number[] => {
  const sum = weights.reduce((acc, weight) => acc + weight, 0);
  if (0 === sum) {
    return weights.map(() => 0);
  }
  const shares = weights.map((weight) => Number((BigInt(total) * BigInt(weight)) / BigInt(sum)));
  let left = total - shares.reduce((acc, share) => acc + share, 0);
  const order = priority.filter((index) => 0 !== weights[index]);
  const step = 0 < left ? 1 : -1;
  for (let i = 0; 0 !== left && order.length; i = (i + 1) % order.length) {
    const at = order[i]!;
    shares[at] = (shares[at] ?? 0) + step;
    left -= step;
  }
  return shares;
};

type Amounts = { userId: number; amount: number }[];

/**
 * A split typed in one currency, converted with one rate. `participants` are nets (paid − owed)
 * and `payers` what several payers paid, in hundredths with the request's sign. The total is
 * converted once; shares and payers are split from it in proportion to what was typed. Leftover
 * hundredths go to the first people for equal splits, else to the payer first; for payers, in
 * their order.
 */
export function convertSplit(args: {
  total: number;
  rate: string;
  splitType: SplitType;
  paidBy: number;
  participants: Amounts;
  payers?: Amounts;
}): { total: number; participants: Amounts; payers?: Amounts } {
  const { participants, payers, paidBy } = args;
  const total = convertAmount(args.total, args.rate);

  const paidTyped = new Map<number, number>(
    payers ? payers.map((payer) => [payer.userId, payer.amount]) : [[paidBy, args.total]],
  );
  const owed = participants.map(
    (participant) => (paidTyped.get(participant.userId) ?? 0) - participant.amount,
  );

  const listOrder = participants.map((_, index) => index);
  const payerIndex = participants.findIndex((participant) => participant.userId === paidBy);
  const sharePriority =
    SplitType.EQUAL === args.splitType || 0 > payerIndex
      ? listOrder
      : [payerIndex, ...listOrder.filter((index) => index !== payerIndex)];
  const shares = allocate(total, owed, sharePriority);

  let convertedPayers: Amounts | undefined;
  let paid: Map<number, number>;
  if (payers) {
    const amounts = allocate(
      total,
      payers.map((payer) => payer.amount),
      payers.map((_, index) => index),
    );
    convertedPayers = payers.map((payer, index) => ({
      userId: payer.userId,
      amount: amounts[index]!,
    }));
    paid = new Map(convertedPayers.map((payer) => [payer.userId, payer.amount]));
  } else {
    paid = new Map([[paidBy, total]]);
  }

  const converted = participants.map((participant, index) => ({
    userId: participant.userId,
    amount: (paid.get(participant.userId) ?? 0) - shares[index]!,
  }));

  return convertedPayers
    ? { total, participants: converted, payers: convertedPayers }
    : { total, participants: converted };
}

/**
 * How to show a rate: the way round that gives a number of 1 or more ("€1 = ₫27,548", never
 * "₫1 = €0.0000363"). Four decimals below 10, two below 1,000, none above. `value` uses "." and
 * no grouping; the screen formats it for the language.
 */
export function rateDisplay(
  rate: string,
  from: string,
  to: string,
): { base: string; quote: string; value: string; inverted: boolean } {
  const fraction = toFraction(rate);
  const inverted = fraction.n < fraction.d;
  const value = inverted ? { n: fraction.d, d: fraction.n } : fraction;
  const places = value.n < 10n * value.d ? 4 : value.n < 1000n * value.d ? 2 : 0;
  const rounded = roundHalfAway(value.n * pow10(places), value.d)
    .toString()
    .padStart(places + 1, '0');
  const text = places
    ? `${rounded.slice(0, rounded.length - places)}.${rounded.slice(rounded.length - places)}`
    : rounded;
  return inverted
    ? { base: to, quote: from, value: text, inverted }
    : { base: from, quote: to, value: text, inverted };
}

/** A rate as typed in the form: a comma read as the decimal mark, spaces dropped. */
/** The rate box's identity: a new pair of currencies mounts a fresh box (typed text, direction). */
export const fxBoxKey = (currency: string, target: string) => `${currency}-${target}`;

export const normaliseRateInput = (raw: string) => raw.replace(/\s+/g, '').replace(',', '.');

const symbolOf = (code: string) =>
  CURRENCIES.find((currency) => currency.code === code)?.symbol ?? code;

/**
 * A rate as people read it, the way round that gives 1 or more: "£1 = €1.1700" in English,
 * "1 £ = 1,1700 €" in Italian (like amounts in each language).
 */
export function formatRate(rate: string, from: string, to: string, lang: string): string {
  const shown = rateDisplay(rate, from, to);
  const [whole = '0', fraction] = shown.value.split('.');
  const locale = lang.startsWith('it') ? 'it-IT' : lang;
  // A number, not a BigInt: the phone app's Intl (Hermes) formats only numbers. Rates' whole
  // parts are far below 2^53, so nothing is lost.
  const grouped = new Intl.NumberFormat(locale, { useGrouping: true }).format(Number(whole));
  const decimal =
    new Intl.NumberFormat(locale).formatToParts(1.5).find((part) => 'decimal' === part.type)
      ?.value ?? '.';
  const number = fraction ? `${grouped}${decimal}${fraction}` : grouped;
  const base = symbolOf(shown.base);
  const quote = symbolOf(shown.quote);
  return lang.startsWith('it') ? `1 ${base} = ${number} ${quote}` : `${base}1 = ${quote}${number}`;
}

/** 1 / rate, to 10 decimals: a rate typed the other way round. */
export const invertRate = (rate: string) => {
  const value = toFraction(rate);
  return toDecimal({ n: value.d, d: value.n }, 10);
};

/**
 * Whether the hand-rate field reads "1 target = x currency" (true) or "1 currency = x target":
 * the way round that reads 1 or more (call 10), judged from the ECB rate, else a stored hand rate,
 * else by putting the currency the ECB doesn't publish (usually worth less) on the right.
 */
export function rateEntryInverted(args: {
  currency: string;
  target: string;
  ecbRate?: string | null;
  manualRate?: string | null;
}): boolean {
  const known = args.ecbRate ?? (args.manualRate ? parseRate(args.manualRate) : null);
  if (known) {
    return rateDisplay(known, args.currency, args.target).inverted;
  }
  return !ECB_CURRENCIES.includes(args.currency) && ECB_CURRENCIES.includes(args.target);
}

/**
 * A rate as typed in the form, read the way the language writes numbers (the way `formatRate`
 * shows them): in Italian "27.548" is twenty-seven thousand and "1,182" one point one eight two;
 * in English the other way round. Returns the normalised rate, or null.
 */
export function readTypedRate(raw: string, lang: string): string | null {
  const text = raw.replace(/\s+/g, '');
  const italian = lang.startsWith('it');
  const group = italian ? '.' : ',';
  const decimal = italian ? ',' : '.';
  const grouped = new RegExp(`^\\d{1,3}(\\${group}\\d{3})+(\\${decimal}\\d+)?$`);
  const plain = grouped.test(text) ? text.split(group).join('') : text;
  return parseRate(italian ? plain.replace(',', '.') : plain.replace(',', '.'));
}
