/**
 * Where the rate of an expense in another currency stands: shared by the website's conversion box
 * (src/components/AddExpense/FxBox.tsx) and the app's, so both read the same states.
 */
import { invertRate, normaliseRateInput, parseRate, rateDisplay } from '~/utils/fx';

export type EcbResult =
  | { ok: true; rate: string; rateDate: string; source: 'ECB' }
  | { ok: false; reason: 'notCovered' | 'unavailable' };

/** Where the rate of an expense in another currency stands, for the box and the save button. */
export type FxStatus = {
  /** The expense is in another currency than it settles in. */
  converting: boolean;
  loading: boolean;
  ecb: EcbResult | undefined;
  /** The rate to use: typed by hand if valid, else the ECB's; null when there is none yet. */
  rate: string | null;
  /** A rate was typed but it isn't one. */
  invalid: boolean;
  refetch: () => void;
};

/** The status from the ECB rate query and what was typed. */
export const fxStatusFrom = ({
  currency,
  target,
  manualRate,
  ecb,
  isFetching,
  refetch,
}: {
  currency: string;
  target: string;
  manualRate: string | null;
  ecb: EcbResult | undefined;
  isFetching: boolean;
  refetch: () => void;
}): FxStatus => {
  const converting = currency !== target;
  const manual = null === manualRate ? null : parseRate(normaliseRateInput(manualRate));
  return {
    converting,
    loading: converting && isFetching && null === manualRate,
    ecb,
    rate: manual ?? (ecb?.ok ? ecb.rate : null),
    invalid: null !== manualRate && '' !== manualRate.trim() && !manual,
    refetch,
  };
};

/** Why saving waits, under the button, when the expense needs a rate it doesn't have yet. */
export const fxSaveBlocker = (status: FxStatus): string | null => {
  if (!status.converting || status.rate) {
    return null;
  }
  if (status.loading) {
    return 'loading';
  }
  return status.ecb && !status.ecb.ok && 'notCovered' === status.ecb.reason
    ? 'app.fx.box.none.save'
    : 'app.fx.box.fail.save';
};

/**
 * After the date changed, the rate the expense had before, when the new day's ECB rate differs:
 * said once, "Rate updated for {date} (it was {old})" (call 6).
 */
export const rateUpdatedFrom = (
  last: { day: string; rate: string } | null,
  day: string,
  ecb: EcbResult | undefined,
): string | null =>
  ecb?.ok && last && last.day !== day && last.rate !== ecb.rate ? last.rate : null;

/** "1.1820" as the language writes it ("1,1820" in Italian), for the rate field. */
export const localDecimal = (value: string, lang: string) =>
  lang.startsWith('it') ? value.replace('.', ',') : value;

/**
 * What the rate field shows for a rate typed earlier: in the field's own direction (1 or more,
 * call 10), written as the language writes decimals; as typed if it isn't a rate.
 */
export const rateFieldText = (
  manualRate: string | null,
  currency: string,
  target: string,
  inverted: boolean,
  lang: string,
): string => {
  if (null === manualRate) {
    return '';
  }
  const parsed = parseRate(normaliseRateInput(manualRate));
  if (!parsed) {
    return manualRate;
  }
  const display = rateDisplay(parsed, currency, target);
  const shown =
    display.inverted === inverted
      ? display.value
      : parseRate(inverted ? invertRate(parsed) : parsed) ?? parsed;
  return localDecimal(shown, lang);
};
