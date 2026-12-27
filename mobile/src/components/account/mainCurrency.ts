/** What Account sends when Main currency is saved (0.8 call 4): nothing when it is unchanged. */
export const mainCurrencyChange = (
  current: string | undefined,
  picked: string,
): { currency: string } | null => (current === picked ? null : { currency: picked });
