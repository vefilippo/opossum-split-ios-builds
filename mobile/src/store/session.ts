/**
 * The session: who is signed in, and what happens to their data on this phone when that ends.
 * No Expo here, so it can be tested; authStore.ts gives it the phone and the server.
 */
import { create } from 'zustand';

import { type SessionUser, type SignInResult } from '@/lib/authApi';
import { createInTurn } from '@/lib/inTurn';
import { type TextFiles } from '@/lib/offline/files';
import {
  type EraseQuestion,
  emptyingFiles,
  hasLeftovers,
  questionBeforeSignIn,
  readLeftovers,
} from '@/lib/offline/leftovers';
import { OUTBOX_FILE } from '@/lib/offline/outboxFile';

import { isSameSession } from './userState';

const TOKEN_KEY = 'opossum.split.sessionToken';
const USER_KEY = 'opossum.split.sessionUser';
/** Whose session the server ended last: a damaged outbox can still be theirs. */
const LAST_USER_KEY = 'opossum.split.lastUserId';

/** What a sign-out still has to do, kept until it is done (`Leaving`). */
const LEAVING_KEY = 'opossum.split.leaving';

/** The longest the server takes at sign-out: with a longer one it refuses the whole request. */
const MAX_PUSH_TOKEN_LENGTH = 255;

/** A session the server still refuses to end after this long is left to expire. */
const GIVE_UP_REVOKING_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * A session given up here that the server hasn't ended yet. The token is only good for that, never
 * to sign in with. `since` is when it was given up.
 */
type PendingRevoke = { token: string; since: number };

type Leaving = {
  /** The person asked for everything here to be erased, and it isn't yet. */
  erase: boolean;
  revokes: PendingRevoke[];
};

const NOTHING_LEFT: Leaving = { erase: false, revokes: [] };

/** Keeps what can be used of what was stored. */
const parseLeaving = (value: unknown, now: number): Leaving => {
  const { erase, revokes } = (value ?? {}) as { erase?: unknown; revokes?: unknown };
  const entries = (Array.isArray(revokes) ? revokes : []) as (Partial<PendingRevoke> | null)[];
  return {
    erase: true === erase,
    revokes: entries.flatMap((entry) =>
      'string' === typeof entry?.token
        ? [{ token: entry.token, since: 'number' === typeof entry.since ? entry.since : now }]
        : [],
    ),
  };
};

type AuthStatus = 'loading' | 'signedOut' | 'signedIn';

/** Signed out on purpose, by the server (expired, signed out elsewhere, blocked), or deleted. */
export type SessionEnd = 'signOut' | 'ended' | 'deleted';

export type SessionDeps = {
  storage: {
    getItem: (key: string) => Promise<string | null>;
    setItem: (key: string, value: string) => Promise<unknown>;
    removeItem: (key: string) => Promise<unknown>;
  };
  files: TextFiles;
  now: () => number;
  /** Ends a session on the server, and its person's notifications to `pushToken`. */
  revoke: (token: string, pushToken: string | null) => Promise<unknown>;
  pushToken: { get: () => Promise<string | null>; forget: () => Promise<unknown> };
  /** What is left of a person outside the offline files: widgets, notifications, caches… */
  forgetPerson: () => Promise<void>;
  eraseSavedData: () => Promise<void>;
  /** The outbox in memory and on disk, with its photos. Rejects when some of it can't be erased. */
  eraseOutbox: () => Promise<void>;
  /** The whole offline folder, also what the others missed. */
  eraseOfflineFiles: () => Promise<void>;
  stopBackgroundSending: () => Promise<void>;
  onSignedIn: () => void;
};

interface AuthState {
  status: AuthStatus;
  token: string | null;
  /** The user returned at sign-in. Use `api.user.me` for fresh data. */
  user: SessionUser | null;
  /**
   * Reads the saved session on app start. When the phone's storage can't be read, nobody is signed
   * in for now, and it may reject.
   */
  hydrate: () => Promise<void>;
  /**
   * Signs in, unless someone else's unsent items are on this phone and `mayErase` answers false:
   * then nobody is signed in, here or on the server, the items stay, and this resolves to false.
   */
  signIn: (
    result: SignInResult,
    mayErase: (question: EraseQuestion) => Promise<boolean>,
  ) => Promise<boolean>;
  /** Erases everything of this person here, then revokes the session. Works offline. */
  signOut: () => Promise<void>;
  /**
   * Ends the session on this phone only. `startedWith` is the token the reason is about: when
   * someone has signed in since, nothing happens.
   */
  clearSession: (reason: SessionEnd, startedWith?: string | null) => Promise<void>;
  /** After deleting `token`'s account, which ended its sessions and push tokens on the server. */
  forgetDeletedAccount: (token: string | null) => Promise<void>;
  /** Ends on the server the sessions it hasn't heard about yet. Never rejects. */
  revokePending: () => Promise<void>;
  /** For a saved session whose person couldn't be read: they are asked of the server. */
  learnUser: (token: string, user: SessionUser) => Promise<void>;
  /** Resolves once a sign-in or sign-out under way is over. */
  settled: () => Promise<void>;
}

const parseUser = (raw: string | null): SessionUser | null => {
  if (!raw) {
    return null;
  }

  try {
    const user = JSON.parse(raw) as SessionUser | null;
    return 'number' === typeof user?.id ? user : null;
  } catch {
    return null;
  }
};

/** Whether what happened to the session `startedWith` is about the one signed in now. */
export const shouldEnd = (reason: SessionEnd, startedWith: string | null, current: string | null) =>
  isSameSession(startedWith, current) ||
  // A 401 got there first and kept the outbox, but the person asked for it to be erased
  ('ended' !== reason && null === current);

/** Goes on after a failure: one step of a sign-out must not stop the others. */
const attempt = async (step: () => Promise<unknown>) => {
  try {
    await step();
    return true;
  } catch (error) {
    console.warn(error);
    return false;
  }
};

export const createAuthStore = (deps: SessionDeps) =>
  create<AuthState>()((set, get) => {
    // A sign-in never overlaps a sign-out still erasing: it would lose its own token or data
    const inTurn = createInTurn();

    /** True once the token is gone. */
    const forgetToken = async () => {
      const isGone = await attempt(() =>
        // Empty is as good as gone
        deps.storage.removeItem(TOKEN_KEY).catch(() => deps.storage.setItem(TOKEN_KEY, '')),
      );
      await attempt(() => deps.storage.removeItem(USER_KEY));
      return isGone;
    };

    /** Inside `inTurn`. The same for a session given up earlier: a newer one is left alone. */
    const forgetGivenUp = async (token: string) => {
      const stored = await deps.storage.getItem(TOKEN_KEY);
      return (null !== stored && token !== stored) || (await forgetToken());
    };

    const leavingInTurn = createInTurn();

    /** Inside `leavingInTurn`. Never rejects; null when it can't be read, maybe only for now. */
    const readLeavingNow = async () => {
      const read = () => deps.storage.getItem(LEAVING_KEY);
      let saved: string | null;
      try {
        saved = await read().catch(read);
      } catch (error) {
        console.warn('Could not read the pending sign-outs:', error);
        return null;
      }
      try {
        return null === saved ? NOTHING_LEFT : parseLeaving(JSON.parse(saved), deps.now());
      } catch (error) {
        console.warn('The pending sign-outs are damaged:', error);
        await attempt(() => deps.storage.removeItem(LEAVING_KEY));
        return NOTHING_LEFT;
      }
    };

    const readLeaving = () => leavingInTurn(readLeavingNow);

    /** Rejects when it can't be written. One that can't be read is replaced. */
    const changeLeaving = (change: (leaving: Leaving) => Leaving) =>
      leavingInTurn(async () => {
        const before = await readLeavingNow();
        const next = change(before ?? NOTHING_LEFT);
        const store = () => deps.storage.setItem(LEAVING_KEY, JSON.stringify(next));
        const write = () =>
          next.erase || next.revokes.length
            ? store()
            : deps.storage.removeItem(LEAVING_KEY).catch(store);
        try {
          await write();
        } catch (error) {
          if (before) {
            throw error;
          }
          await attempt(() => deps.storage.removeItem(LEAVING_KEY));
          await write();
        }
      });

    const markErased = () => changeLeaving((leaving) => ({ ...leaving, erase: false }));

    /** Those that couldn't be written down: tried as long as the app runs. */
    let unsaved: PendingRevoke[] = [];

    /** In one write, so a kill never leaves a session that is half given up. */
    const startLeaving = async (erase: boolean, revoke: PendingRevoke | null) => {
      const added = revoke ? [revoke] : [];
      const saved = await attempt(() =>
        changeLeaving((leaving) => ({
          erase: erase || leaving.erase,
          revokes: [
            ...leaving.revokes,
            ...added.filter(({ token }) => leaving.revokes.every((other) => token !== other.token)),
          ],
        })),
      );
      if (!saved) {
        unsaved = [...unsaved, ...added];
      }
    };

    /** Inside `inTurn`. The entry goes last: until then it keeps the token from coming back. */
    const dropRevoke = async (pending: PendingRevoke) => {
      if (!(await forgetGivenUp(pending.token))) {
        return;
      }
      unsaved = unsaved.filter((other) => pending.token !== other.token);
      await changeLeaving((leaving) => ({
        ...leaving,
        revokes: leaving.revokes.filter((other) => pending.token !== other.token),
      }));
    };

    /** True when the server has ended it, or never will. */
    const revoke = async ({ token, since }: PendingRevoke, pushToken: string | null) => {
      try {
        await deps.revoke(token, pushToken);
        return true;
      } catch (error) {
        console.warn(error);
        // 0 when the server didn't answer
        const { status = 0 } = error as { status?: number };
        return (
          // The server doesn't know this session any more
          401 === status || (0 < status && GIVE_UP_REVOKING_MS < deps.now() - since)
        );
      }
    };

    /** The session `signOut` is ending on the server right now. */
    let signingOut: string | null = null;

    const revokesInTurn = createInTurn();
    const revokePending = () =>
      revokesInTurn(async () => {
        const saved = (await readLeaving())?.revokes ?? [];
        for (const pending of [...saved, ...unsaved]) {
          // Without the push token: someone may have signed in since, maybe the same person. The
          // server drops what a session registered together with the session.
          if (pending.token !== signingOut && (await revoke(pending, null))) {
            await attempt(() => inTurn(() => dropRevoke(pending)));
          }
        }
      });

    /** Ends a session nobody got into. */
    const giveBack = async (token: string) => {
      await startLeaving(false, { token, since: deps.now() });
      void revokePending();
    };

    /** The outbox and the whole offline folder. True once the folder is gone. */
    const eraseItems = async () => {
      const isErased = await attempt(deps.eraseOutbox);
      const isFolderGone = await attempt(deps.eraseOfflineFiles);
      if (hasLeftovers(await readLeftovers(deps.files))) {
        // Nothing has loaded the outbox, or the file can't be deleted
        await attempt(() => emptyingFiles(deps.files).remove(OUTBOX_FILE));
      }
      if (!isErased) {
        // With its file gone, the list in memory goes too: a later save would write it again
        await attempt(deps.eraseOutbox);
      }
      return isFolderGone;
    };

    /** Everything of the person who left. What fails is done again at the next start. */
    const eraseAll = async () => {
      const isTokenGone = await forgetToken();
      await attempt(deps.pushToken.forget);
      await attempt(deps.forgetPerson);
      await attempt(deps.eraseSavedData);
      const isFolderGone = await eraseItems();
      await attempt(() => deps.storage.removeItem(LAST_USER_KEY));
      if (isTokenGone && isFolderGone) {
        await attempt(markErased);
      }
    };

    /** Inside `inTurn`. Goes on with a sign-out that was cut short; false when there is none. */
    const finishErasing = async () => {
      if (!(await readLeaving())?.erase) {
        return false;
      }
      await eraseAll();
      return true;
    };

    /** Inside `inTurn`. True when it ended. `pending`: what the server must still be told. */
    const end = async (
      reason: SessionEnd,
      startedWith: string | null,
      pending: PendingRevoke | null = null,
    ) => {
      const { token, user } = get();
      if (!shouldEnd(reason, startedWith, token)) {
        return false;
      }
      // First, so nothing more is saved or sent as this person
      set({ status: 'signedOut', token: null, user: null });
      if ('ended' === reason) {
        await forgetToken();
        await attempt(deps.forgetPerson);
        await attempt(deps.eraseSavedData);
        await attempt(() =>
          user
            ? deps.storage.setItem(LAST_USER_KEY, String(user.id))
            : deps.storage.removeItem(LAST_USER_KEY),
        );
      } else {
        await startLeaving(true, pending);
        await eraseAll();
      }
      // Last: it also stops the background run this may be happening in
      await attempt(deps.stopBackgroundSending);
      return true;
    };

    const lastUserId = async () => {
      const saved = await deps.storage.getItem(LAST_USER_KEY).catch(() => null);
      return null === saved ? null : Number(saved);
    };

    return {
      status: 'loading',
      token: null,
      user: null,

      hydrate: async () => {
        const before = get();
        if ('signedIn' === before.status) {
          return;
        }
        /** Until a start can read the session, nothing of its person may show outside the app. */
        const leaveSignedOut = async () => {
          if (before === get()) {
            set({ status: 'signedOut', token: null, user: null });
          }
          await inTurn(async () => {
            // Someone may have signed in meanwhile
            if (!get().token) {
              await attempt(deps.forgetPerson);
            }
          });
        };
        try {
          const leaving = await readLeaving();
          if (!leaving) {
            // The saved session may have been given up: nobody is signed in until a start can tell
            throw new Error("The pending sign-outs can't be read");
          }
          const { erase, revokes } = leaving;
          if (erase) {
            await inTurn(finishErasing);
          }
          const [token, rawUser] = await Promise.all([
            deps.storage.getItem(TOKEN_KEY),
            deps.storage.getItem(USER_KEY),
          ]);
          // Someone signed in meanwhile, or the background run read it first
          if (before !== get()) {
            return;
          }
          // Given up already, but still stored
          const isLeft =
            erase || [...revokes, ...unsaved].some((pending) => token === pending.token);
          set(
            token && !isLeft
              ? { status: 'signedIn', token, user: parseUser(rawUser) }
              : { status: 'signedOut', token: null, user: null },
          );
          if (token && isLeft) {
            await attempt(() => inTurn(() => forgetGivenUp(token)));
          }
        } catch (error) {
          await leaveSignedOut();
          throw error;
        }
      },

      signIn: async ({ token, user }, mayErase) => {
        try {
          const question = await inTurn(async () => {
            const wasErasing = await finishErasing();
            const leftovers = await readLeftovers(deps.files);
            if (wasErasing && hasLeftovers(leftovers)) {
              throw new Error('Could not erase what the last person left');
            }
            return questionBeforeSignIn(leftovers, user.id, await lastUserId());
          });
          // Not in turn: nothing else may have to wait for a person to answer
          if (question && !(await mayErase(question))) {
            await giveBack(token);
            return false;
          }
          await inTurn(async () => {
            if (question) {
              await attempt(deps.eraseSavedData);
              await eraseItems();
              // Nobody gets in next to someone else's items
              if (hasLeftovers(await readLeftovers(deps.files))) {
                throw new Error('Could not erase someone else’s items');
              }
            }
            // A session that couldn't be read is still stored, and the server must end it too. First,
            // so that a kill from here on doesn't bring it back
            const stored = await deps.storage.getItem(TOKEN_KEY).catch(() => null);
            if (stored && token !== stored) {
              await startLeaving(false, { token: stored, since: deps.now() });
            }
            // Still marked, the next start would erase what this person saves: if the mark can't be
            // cleared, nobody gets in. The old token goes first, as the mark keeps it from coming back
            if (!(await forgetToken())) {
              throw new Error('Could not remove the last session');
            }
            await markErased();
            // The token last: without it there is no session
            await deps.storage.setItem(USER_KEY, JSON.stringify(user));
            await deps.storage.setItem(TOKEN_KEY, token);
            await attempt(() => deps.storage.removeItem(LAST_USER_KEY));
            deps.onSignedIn();
            set({ status: 'signedIn', token, user });
          });
          return true;
        } catch (error) {
          await giveBack(token);
          await attempt(() => inTurn(() => forgetGivenUp(token)));
          throw error;
        }
      },

      signOut: () => {
        const { token } = get();
        signingOut = token;
        return inTurn(async () => {
          const registered = await deps.pushToken.get().catch(() => null);
          // One left out goes with the session that registered it
          const pushToken =
            registered && MAX_PUSH_TOKEN_LENGTH >= registered.length ? registered : null;
          const pending = token ? { token, since: deps.now() } : null;
          // This phone first: waiting for the server would leave time to add an expense that is
          // then erased without a word
          if ((await end('signOut', token, pending)) && pending) {
            if (await revoke(pending, pushToken)) {
              await attempt(() => dropRevoke(pending));
            }
          }
        }).finally(() => {
          signingOut = null;
        });
      },

      clearSession: (reason, startedWith = get().token) =>
        inTurn(async () => {
          await end(reason, startedWith);
        }),

      forgetDeletedAccount: (token) =>
        inTurn(async () => {
          await end('deleted', token);
        }),

      revokePending,

      learnUser: (token, user) =>
        inTurn(async () => {
          if (token === get().token && !get().user) {
            await attempt(() => deps.storage.setItem(USER_KEY, JSON.stringify(user)));
            set({ user });
          }
        }),

      settled: () => inTurn(async () => {}),
    };
  });
