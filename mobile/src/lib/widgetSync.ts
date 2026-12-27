/** What the home-screen widget is handed (B3b): nothing while signed out. */
export const widgetSessionFor = (token: string | null, apiUrl: string, lang: string) =>
  token ? { token, apiUrl, lang } : null;

/**
 * The app came back to the front: hand the session over again rather than only asking for a
 * refresh, so a widget that lost it (a refused refresh, a damaged file) recovers while the app is
 * signed in (B3b final review). Handing over the same session keeps the numbers and refreshes.
 */
export const widgetOnForeground = async (
  token: string | null,
  apiUrl: string,
  lang: string,
  hand: (session: { token: string; apiUrl: string; lang: string }) => Promise<void>,
) => {
  const session = widgetSessionFor(token, apiUrl, lang);
  if (session) {
    await hand(session);
  }
};
