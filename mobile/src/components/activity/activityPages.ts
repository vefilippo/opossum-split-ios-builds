/**
 * The Activity feed's pages (user.getActivity, like the website): flattened in order, each expense
 * once, and when to ask for the next page. Pure, so it can be tested.
 */
export const activityEntries = <T extends { expenseId: string }>(
  pages: { items: T[] }[] | undefined,
): T[] => {
  const seen = new Set<string>();
  return (pages ?? []).flatMap((page) =>
    page.items.filter((item) => {
      if (seen.has(item.expenseId)) {
        return false;
      }
      seen.add(item.expenseId);
      return true;
    }),
  );
};

/**
 * At the end of the list, or while searching (search covers only what's loaded, so it keeps
 * loading until the end), as long as a page isn't already on its way.
 */
export const shouldLoadMore = ({
  hasNextPage,
  isFetching,
}: {
  hasNextPage: boolean;
  isFetching: boolean;
  searching: boolean;
}) => hasNextPage && !isFetching;
