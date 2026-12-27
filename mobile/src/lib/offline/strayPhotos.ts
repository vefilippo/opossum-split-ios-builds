/** Clears photo copies no item uses, once per start. */
import { type Leftovers } from './leftovers';

type RouteState = { routes?: readonly { name: string; state?: unknown }[] };

/** The add form is somewhere in the navigation, also under another screen. */
export const isAddFormOpen = (state: unknown): boolean =>
  ((state as RouteState | undefined)?.routes ?? []).some(
    (route) => 'add' === route.name || isAddFormOpen(route.state),
  );

/**
 * False when it should be tried again later. An open form has photos that belong to no item yet,
 * and with something unreadable nobody knows which photos are used.
 */
export const clearStrayPhotos = async (deps: {
  readLeftovers: () => Promise<Leftovers>;
  formOpen: () => boolean;
  deleteStrayPhotos: (usedUris: string[]) => Promise<void>;
}): Promise<boolean> => {
  if (deps.formOpen()) {
    return false;
  }
  const { items, unreadable } = await deps.readLeftovers();
  // Again: it can have been opened during the read
  if (deps.formOpen()) {
    return false;
  }
  if (!unreadable) {
    await deps.deleteStrayPhotos(items.flatMap(({ photo }) => (photo ? [photo.uri] : [])));
  }
  return true;
};
