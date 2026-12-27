/** Where a notification opens: its web-style `data.url` mapped to an app route. */
import { type Href } from 'expo-router';

const PUSH_ROUTES: { pattern: RegExp; route: (id: string) => string }[] = [
  // The web's group expense URL, in case a payload uses it.
  { pattern: /^\/groups\/\d+\/expenses\/([\w-]+)$/, route: (id) => `/expenses/${id}` },
  { pattern: /^\/expenses\/([\w-]+)$/, route: (id) => `/expenses/${id}` },
  { pattern: /^\/groups\/(\d+)$/, route: (id) => `/groups/${id}` },
  { pattern: /^\/balances\/(\d+)$/, route: (id) => `/balances/${id}` },
  // A reply to your feedback (2026-12-17)
  { pattern: /^\/feedback\/([\w-]+)$/, route: (id) => `/feedback/${id}` },
  { pattern: /^\/(activity|groups|balances|account)$/, route: (tab) => `/${tab}` },
];

/** The app route for a notification's `data.url`, or `null` for anything we don't know. */
export const getPushRoute = (url: unknown): Href | null => {
  if ('string' !== typeof url) {
    return null;
  }

  // Accept full URLs too (https://split.opossum.tech/groups/5) and drop any query string.
  const path = url
    .replace(/^[a-z]+:\/\/[^/]+/i, '')
    .replace(/[?#].*$/, '')
    .replace(/\/+$/, '');

  const match = PUSH_ROUTES.map(({ pattern, route }) => {
    const id = pattern.exec(path)?.[1];
    return id ? route(id) : null;
  }).find(Boolean);

  return (match ?? null) as Href | null;
};
