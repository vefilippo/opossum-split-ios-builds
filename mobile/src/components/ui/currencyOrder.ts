/**
 * The currency list's order (call 10): the currency the expense settles in (the group's, or the
 * main one) first, then the recently used ones, then everything else. No duplicates.
 */
export const orderCurrencies = (pinned: string, recent: string[], all: string[]): string[] => {
  const seen = new Set<string>();
  return [pinned, ...recent, ...all].filter((code) => {
    if (seen.has(code) || !all.includes(code)) {
      return false;
    }
    seen.add(code);
    return true;
  });
};
