/**
 * What is still unsent on this phone, read from the file itself: nobody may be signed in, or the
 * outbox may not have been loaded. Decides when a person has to be asked before it is erased.
 */
import { type TextFiles } from './files';
import { OUTBOX_FILE, parseOutbox, serializeOutbox } from './outboxFile';
import { type OutboxItem } from './types';

/** Where the outbox first sets aside what it couldn't read (outbox.ts); the test compares them. */
const DAMAGED_FILE = 'outbox.damaged.json';

export type Leftovers = {
  /** Everyone's items. */
  items: OutboxItem[];
  /** There is something that can't be read, so nobody knows how many items, or whose. */
  unreadable: boolean;
};

/** Never throws: a file that can't be opened is one that can't be read. */
export const readLeftovers = async (files: TextFiles): Promise<Leftovers> => {
  try {
    const parsed = parseOutbox(await files.readText(OUTBOX_FILE));
    const setAside = null !== (await files.readText(DAMAGED_FILE));
    return parsed.ok
      ? { items: parsed.items, unreadable: parsed.damaged || setAside }
      : { items: [], unreadable: true };
  } catch (error) {
    console.warn('Could not read the unsent items:', error);
    return { items: [], unreadable: true };
  }
};

/** What would be erased; `count` is null when it can't be known. */
export type EraseQuestion = { count: number | null };

export const hasLeftovers = ({ items, unreadable }: Leftovers) => 0 < items.length || unreadable;

const countOf = ({ items, unreadable }: Leftovers) => (unreadable ? null : items.length);

/**
 * Asked before `userId` signs in on a phone with someone else's items. An unreadable file doesn't
 * say whose it is, so it is taken for someone else's unless the last session here was this
 * person's: then they keep it, and the outbox tells them it is damaged.
 */
export const questionBeforeSignIn = (
  leftovers: Leftovers,
  userId: number,
  lastUserId: number | null,
): EraseQuestion | null =>
  leftovers.items.some((item) => userId !== item.userId) ||
  (leftovers.unreadable && userId !== lastUserId)
    ? // All of them, as all are erased
      { count: countOf(leftovers) }
    : null;

/** Asked before a deliberate sign-out, which erases everything, refused items too. */
export const questionBeforeSignOut = (leftovers: Leftovers): EraseQuestion | null =>
  hasLeftovers(leftovers) ? { count: countOf(leftovers) } : null;

/** An outbox file that can't be deleted is emptied instead: its items must not come back. */
export const emptyingFiles = (files: TextFiles): TextFiles => ({
  ...files,
  remove: async (name) => {
    try {
      await files.remove(name);
    } catch (error) {
      if (OUTBOX_FILE !== name) {
        throw error;
      }
      await files.writeText(name, serializeOutbox([]));
    }
  },
});
