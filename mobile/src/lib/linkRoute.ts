/**
 * App Links (B3c): the app screen for a split.opossum.tech link. The website has a few deeper
 * pages than the app (an expense inside a group or a balance); those open the expense itself.
 */
const SITE_HOST = 'split.opossum.tech';

const ROUTES: { pattern: RegExp; to: (match: RegExpMatchArray, search: string) => string }[] = [
  { pattern: /^\/join-group\/?$/, to: (_, search) => `/join-group${search}` },
  // The website's join step after signing in
  { pattern: /^\/groups\/join\/?$/, to: (_, search) => `/join-group${search}` },
  { pattern: /^\/groups\/(\d+)\/?$/, to: ([, id]) => `/groups/${id}` },
  {
    pattern: /^\/(?:groups|balances)\/\d+\/expenses\/([\w-]+)\/?$/,
    to: ([, id]) => `/expenses/${id}`,
  },
  { pattern: /^\/expenses\/([\w-]+)\/?$/, to: ([, id]) => `/expenses/${id}` },
  { pattern: /^\/balances(?:\/expenses)?\/?$/, to: () => '/balances' },
  { pattern: /^\/balances\/(\d+)\/?$/, to: ([, id]) => `/balances/${id}` },
];

export const appPathForLink = (path: string): string => {
  let url: URL;
  try {
    url = new URL(path);
  } catch {
    // An app route already (Expo Router passes those as paths)
    return path;
  }
  if ('https:' !== url.protocol || SITE_HOST !== url.host) {
    return path;
  }
  for (const { pattern, to } of ROUTES) {
    const match = url.pathname.match(pattern);
    if (match) {
      return to(match, url.search);
    }
  }
  return '/';
};
