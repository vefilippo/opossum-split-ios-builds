import { type KeyValueStore, moveStoredValue } from '~/utils/moveStoredValue';

/**
 * Storage keys renamed in B2c-1 (new → old). The first read of a new key moves what an older
 * build saved under the old one, so an updated app stays signed in and keeps its settings.
 */
export const LEGACY_KEYS: Readonly<Record<string, string>> = {
  'opossum.split.sessionToken': 'splitpro.sessionToken',
  'opossum.split.sessionUser': 'splitpro.sessionUser',
  'opossum.split.language': 'splitpro.language',
  'opossum.split.whatsNew': 'splitpro.whatsNew',
  'opossum.split.pushToken': 'splitpro.pushToken',
  'opossum.split.pushOptedOut': 'splitpro.pushOptedOut',
  'opossum.split.pushAsked': 'splitpro.pushAsked',
  'opossum.split.recentCurrencies': 'splitpro.recentCurrencies',
};

type Storage = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<unknown>;
  removeItem: (key: string) => Promise<unknown>;
};

/** `store`, with reads of a renamed key going through its old name first. */
export const withLegacyKeys = <S extends Storage>(
  store: S,
  legacy: Readonly<Record<string, string>>,
): Storage => ({
  getItem: (key) => {
    const old = legacy[key];
    return old ? moveStoredValue(store as KeyValueStore, old, key) : store.getItem(key);
  },
  setItem: (key, value) => store.setItem(key, value),
  removeItem: (key) => store.removeItem(key),
});
