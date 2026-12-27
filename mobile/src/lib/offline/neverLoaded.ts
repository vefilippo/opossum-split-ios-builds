/**
 * Nothing to show and no way to get it: say it needs a connection, rather than show a spinner that
 * never ends. The question is paused with no connection at all; behind a Wi-Fi without internet
 * (a hotel's sign-in page) it is asked and fails. Screens use `useNotOnPhone`.
 */
export const isNeverLoaded = (
  query: { data: unknown; fetchStatus: string; isError?: boolean },
  offline = false,
) => undefined === query.data && ('paused' === query.fetchStatus || (offline && !!query.isError));
