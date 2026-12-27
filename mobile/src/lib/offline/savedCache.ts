/**
 * The saved data: server answers kept in a private file, so the app opens with what was last seen.
 * It belongs to one person, and only what they loaded in the last 90 days is kept. No React Native
 * here: the app's one instance is in savedData.ts.
 */
import {
  type DehydratedState,
  type QueryClient,
  type QueryKey,
  dehydrate,
  hashQueryKey,
  hydrate,
} from '@tanstack/react-query';
import { parse, stringify } from 'superjson';

import { type TextFiles } from './files';
import { dropRank, firstPageOnly, isSavedKey } from './savedKeys';

const FILE_NAME = 'saved-data.json';
/** Raise it when the app can no longer read the answers an older version saved. */
const VERSION = 1;
const MAX_AGE = 90 * 24 * 60 * 60 * 1000;
const WRITE_EVERY = 2000;
/** Doubled after each failed write, up to the longest wait. */
const RETRY_WRITE_AFTER = 30_000;
const MAX_RETRY_WRITE_AFTER = 5 * 60_000;
const MAX_DETAILS = 200;
/** About 5 MB of text. */
const MAX_TEXT = 5 * 1024 * 1024;
/** Reading a larger file could stop the app from opening. */
const MAX_FILE_BYTES = 20 * 1024 * 1024;

type SavedQuery = {
  key: QueryKey;
  updatedAt: number;
  /** superjson text, for the dates. */
  data: string;
};

type SavedFile = {
  version: number;
  userId: number;
  fetchedAheadAt: number | null;
  queries: SavedQuery[];
};

type Session = {
  client: QueryClient;
  userId: number;
  fetchedAheadAt: number | null;
  /** Until the file has been read, writing would replace it with less. */
  restored: boolean;
  unsubscribe: () => void;
};

const parseFile = (text: string | null, userId: number): SavedFile | null => {
  if (null === text) {
    return null;
  }
  const file = JSON.parse(text) as SavedFile | null;
  return VERSION === file?.version && userId === file.userId ? file : null;
};

export const createSavedCache = ({ files, now }: { files: TextFiles; now: () => number }) => {
  let session: Session | null = null;
  /** Whose data the query client may hold. */
  let owner: number | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let retryAfter = RETRY_WRITE_AFTER;
  let lastTask: Promise<unknown> = Promise.resolve();
  // Turning a long list into text is slow on a phone: only answers that changed are done again
  const texts = new WeakMap<object, string>();

  /** File work runs one at a time, in order, so an erase always comes after a write under way. */
  const inTurn = <T>(task: () => Promise<T>): Promise<T> => {
    const result = lastTask.then(task);
    lastTask = result.catch(() => null);
    return result;
  };

  const isRecent = (updatedAt: number) => now() - updatedAt < MAX_AGE;

  const textOf = (data: unknown) => {
    const known = 'object' === typeof data && null !== data ? texts.get(data) : undefined;
    if (undefined !== known) {
      return known;
    }
    const text = stringify(firstPageOnly(data));
    if ('object' === typeof data && null !== data) {
      texts.set(data, text);
    }
    return text;
  };

  const compose = ({ client, userId, fetchedAheadAt }: Session) => {
    const { queries } = dehydrate(client, {
      dehydrateMutations: false,
      // By data, not status: after a failed refresh the last good answer is still there
      shouldDehydrateQuery: ({ queryKey, state }) =>
        undefined !== state.data && isSavedKey(queryKey) && isRecent(state.dataUpdatedAt),
    });
    // In the order they matter, newest first
    const ranked = queries
      .map(({ queryKey, state }) => ({ queryKey, state, rank: dropRank(queryKey) }))
      .sort((a, b) => a.rank - b.rank || b.state.dataUpdatedAt - a.state.dataUpdatedAt);
    const saved: SavedQuery[] = [];
    let size = 0;
    let details = 0;
    for (const { queryKey, state, rank } of ranked) {
      if (2 === rank && ++details > MAX_DETAILS) {
        break;
      }
      const data = textOf(state.data);
      // One too large doesn't cost the ones after it
      if (0 < rank && size + data.length > MAX_TEXT) {
        continue;
      }
      size += data.length;
      saved.push({ key: queryKey, updatedAt: state.dataUpdatedAt, data });
    }
    const file: SavedFile = { version: VERSION, userId, fetchedAheadAt, queries: saved };
    return JSON.stringify(file);
  };

  const restore = (target: Session, text: string | null) => {
    const file = parseFile(text, target.userId);
    if (!file) {
      return;
    }
    const toQuery = ({ key, updatedAt, data: dataText }: SavedQuery) => {
      if (
        !isSavedKey(key) ||
        !isRecent(updatedAt) ||
        // Anything loaded in this run is newer, even if the clock has been put back since
        undefined !== target.client.getQueryData(key)
      ) {
        return [];
      }
      const data = parse<unknown>(dataText);
      if ('object' === typeof data && null !== data) {
        texts.set(data, dataText);
      }
      return [
        {
          queryKey: key,
          queryHash: hashQueryKey(key),
          state: {
            data,
            dataUpdateCount: 1,
            dataUpdatedAt: updatedAt,
            error: null,
            errorUpdateCount: 0,
            errorUpdatedAt: 0,
            fetchFailureCount: 0,
            fetchFailureReason: null,
            fetchMeta: null,
            // Shown at once, and refreshed by the first screen that uses it
            isInvalidated: true,
            status: 'success',
            fetchStatus: 'idle',
          },
        } satisfies DehydratedState['queries'][number],
      ];
    };
    const queries = file.queries.flatMap((entry) => {
      try {
        return toQuery(entry);
      } catch (error) {
        // One that can't be read doesn't cost the others
        console.warn(error);
        return [];
      }
    });
    target.fetchedAheadAt = file.fetchedAheadAt;
    hydrate(target.client, { mutations: [], queries } satisfies DehydratedState);
  };

  const cancelTimer = () => {
    if (null !== timer) {
      clearTimeout(timer);
      timer = null;
    }
  };

  /** Writes now what is waiting to be written, e.g. as the app goes to the background. */
  const flush = async () => {
    const current = session;
    if (null === timer || !current) {
      return;
    }
    cancelTimer();
    await inTurn(async () => {
      if (current === session) {
        await files.writeText(FILE_NAME, compose(current));
        retryAfter = RETRY_WRITE_AFTER;
      }
    }).catch((error: unknown) => {
      console.warn(error);
      // A change during the write must not bring the retry forward
      cancelTimer();
      scheduleWrite(retryAfter);
      retryAfter = Math.min(retryAfter * 2, MAX_RETRY_WRITE_AFTER);
    });
  };

  const scheduleWrite = (delay = WRITE_EVERY) => {
    if (session?.restored && null === timer) {
      timer = setTimeout(() => void flush(), delay);
    }
  };

  /** Stops saving. The file stays. */
  const close = () => {
    cancelTimer();
    session?.unsubscribe();
    session = null;
  };

  /** Restores this person's data and keeps saving it. False when closed or erased meanwhile. */
  const open = async (client: QueryClient, userId: number | null): Promise<boolean> => {
    close();
    if (null !== owner && userId !== owner) {
      client.clear();
    }
    owner = userId;
    // Without knowing whose it is, nothing is restored or saved
    if (null === userId) {
      return true;
    }
    const mine: Session = {
      client,
      userId,
      fetchedAheadAt: null,
      restored: false,
      unsubscribe: client.getQueryCache().subscribe((event) => {
        if (
          'updated' === event.type &&
          'success' === event.action.type &&
          isSavedKey(event.query.queryKey)
        ) {
          scheduleWrite();
        }
      }),
    };
    session = mine;

    const text = await inTurn(() => files.readText(FILE_NAME, MAX_FILE_BYTES)).catch(
      (error: unknown) => {
        console.warn(error);
        return null;
      },
    );
    if (mine !== session) {
      return false;
    }
    try {
      restore(mine, text);
    } catch (error) {
      // Damaged: start empty, the server has it all
      console.warn(error);
    }
    mine.restored = true;
    // What loaded during the read, and a file of someone else's or too old to use, replaced
    scheduleWrite();
    return true;
  };

  /** Deletes the file and stops saving until the next `open`. Never throws. */
  const erase = async () => {
    close();
    // Signing out clears the client (ApiProvider), so the next person's first answers are theirs
    owner = null;
    await inTurn(() => files.remove(FILE_NAME)).catch(console.warn);
  };

  return {
    open,
    close,
    flush,
    erase,
    fetchedAheadAt: () => session?.fetchedAheadAt ?? null,
    setFetchedAheadAt: (at: number) => {
      if (session) {
        session.fetchedAheadAt = at;
        scheduleWrite();
      }
    },
  };
};
