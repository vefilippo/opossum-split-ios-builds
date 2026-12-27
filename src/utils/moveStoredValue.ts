/** A key-value store: localStorage (sync) or the app's secure storage (async). */
export type KeyValueStore = {
  getItem: (key: string) => string | null | Promise<string | null>;
  setItem: (key: string, value: string) => unknown;
  removeItem: (key: string) => unknown;
};

/**
 * Reads `to`, first moving a value kept under the old name `from` (a renamed key). When both hold
 * a value the new one wins; the old key is removed either way.
 */
export const moveStoredValue = async (
  store: KeyValueStore,
  from: string,
  to: string,
): Promise<string | null> => {
  const current = await store.getItem(to);
  const old = await store.getItem(from);
  if (null === old) {
    return current;
  }
  if (null === current) {
    await store.setItem(to, old);
  }
  await store.removeItem(from);
  return current ?? old;
};

/** `moveStoredValue` for a synchronous store such as localStorage, for code that reads it inline. */
export const moveStoredValueSync = (
  store: {
    getItem: (key: string) => string | null;
    setItem: (key: string, value: string) => unknown;
    removeItem: (key: string) => unknown;
  },
  from: string,
  to: string,
): string | null => {
  const current = store.getItem(to);
  const old = store.getItem(from);
  if (null === old) {
    return current;
  }
  if (null === current) {
    store.setItem(to, old);
  }
  store.removeItem(from);
  return current ?? old;
};
