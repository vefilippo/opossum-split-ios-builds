/** React Native's network cache, in the app's cache folder: an answer is `<hash>.0` and `.1`. */
export const NETWORK_CACHE_FOLDER = 'http-cache';

/** The cache's own `journal` stays: it names no one, and the cache is open while the app runs. */
export const isStoredAnswer = (name: string) => /^[0-9a-f]{32}\.\d/.test(name);
