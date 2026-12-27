/**
 * What the amount does when the balance it pays changes with the sheet open. The sheet opens on
 * saved balances, so the refresh that starts with it may correct the amount, with Save off until
 * it ends. After that the amount is the person's, and only a line says the balance is different.
 */
export const balanceChange = ({
  picked,
  current,
  refreshed,
  touched,
}: {
  /** The balance the amount was filled in from. */
  picked: number;
  current: number;
  /** The first refresh had already ended before this balance came. */
  refreshed: boolean;
  /** The amount was typed in or tapped, even if it still reads the same. */
  touched: boolean;
}): 'same' | 'follow' | 'say_so' => {
  if (picked === current) {
    return 'same';
  }
  return refreshed || touched ? 'say_so' : 'follow';
};

/** On a dead connection a request can hang for minutes: Save doesn't wait longer than this. */
export const FIRST_REFRESH_LIMIT_MS = 4000;

export type FirstRefreshStep = {
  /** How long the sheet has been open; null while it is first drawn. */
  openFor: number | null;
  fetchStatus: string;
  failureCount: number;
  offline: boolean;
};

/**
 * Whether the refresh that starts with the sheet is over, given whether it was a moment ago: once
 * over, it stays so. On the first drawing the failures are still those of an earlier refresh.
 */
export const isFirstRefreshOver = (
  over: boolean,
  { openFor, fetchStatus, failureCount, offline }: FirstRefreshStep,
) =>
  over ||
  offline ||
  'fetching' !== fetchStatus ||
  (null !== openFor && (0 < failureCount || FIRST_REFRESH_LIMIT_MS <= openFor));
