/**
 * Fetching ahead: while online, quietly loads what the person may need offline, so any friend or
 * current group can be opened or chosen, even one never opened before.
 */
const EVERY = 60 * 60 * 1000;
/** After a run that was cut short. */
const RETRY_AFTER = 5 * 60 * 1000;
const GROUPS_WITH_EXPENSES = 20;
const MAX_FRIENDS = 20;
/** In a row: then it's the server or the connection, not one group or friend. */
const MAX_FAILURES = 3;

/** Answers younger than this aren't fetched again. */
export const PREFETCH_STALE_TIME = EVERY;

export type RecentGroup = { id: number; createdAt: Date; expenses: { createdAt: Date }[] };

const lastUsed = ({ createdAt, expenses }: RecentGroup) =>
  (expenses[0]?.createdAt ?? createdAt).getTime();

/** Most recently used first. `expenses` holds the latest one, as the server sends it. */
export const groupsByActivity = <T extends RecentGroup>(groups: T[]): T[] =>
  [...groups].sort((a, b) => lastUsed(b) - lastUsed(a));

/** Who the person may settle up with. The server puts the largest balances first. */
export const friendsWithBalance = (balances: { friendId: number; amount: number }[]) =>
  balances
    .filter(({ amount }) => 0 !== amount)
    .slice(0, MAX_FRIENDS)
    .map(({ friendId }) => friendId);

type PrefetchDeps = {
  now: () => number;
  /** Online and still signed in: checked before every request. */
  canRun: () => boolean;
  lastRunAt: () => number | null;
  setLastRunAt: (at: number) => void;
  /** The friends, every current group with its members, and the balances. */
  fetchLists: () => Promise<{ groups: RecentGroup[]; friendIds: number[] }>;
  fetchGroup: (groupId: number, withExpenses: boolean) => Promise<unknown>;
  fetchFriend: (friendId: number) => Promise<unknown>;
};

/**
 * Returns the run: safe to call at any time, it does nothing when it isn't due. Never throws. After
 * a run that was cut short it runs again by itself, until `stop` is called.
 */
export const createPrefetch = (deps: PrefetchDeps) => {
  let running = false;
  let cutShortAt: number | null = null;
  let retry: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;

  const cancelRetry = () => {
    if (null !== retry) {
      clearTimeout(retry);
      retry = null;
    }
  };

  // Either way round: the clock may have been ahead at the time
  const hasPassed = (time: number, since: number | null) =>
    null === since || Math.abs(deps.now() - since) >= time;
  const isDue = () => hasPassed(EVERY, deps.lastRunAt()) && hasPassed(RETRY_AFTER, cutShortAt);

  /** False when cut short: that doesn't count as a run, so a later one carries on. */
  const fetchAll = async () => {
    const { groups, friendIds } = await deps.fetchLists();
    const steps = [
      ...groupsByActivity(groups).map(
        ({ id }, index) =>
          () =>
            deps.fetchGroup(id, GROUPS_WITH_EXPENSES > index),
      ),
      ...friendIds.map((id) => () => deps.fetchFriend(id)),
    ];
    let failures = 0;
    for (const step of steps) {
      if (!deps.canRun() || MAX_FAILURES <= failures) {
        return false;
      }
      try {
        await step();
        failures = 0;
      } catch {
        failures++;
      }
    }
    return deps.canRun() && MAX_FAILURES > failures;
  };

  const run = async () => {
    if (stopped || running || !deps.canRun() || !isDue()) {
      return;
    }
    running = true;
    // The lists didn't load: the screens that need them say so themselves
    const finished = await fetchAll().catch(() => false);
    if (finished) {
      deps.setLastRunAt(deps.now());
    }
    cutShortAt = finished ? null : deps.now();
    running = false;
    cancelRetry();
    if (!finished && !stopped) {
      retry = setTimeout(() => {
        // The wait is over, even if the timer is a moment early by the clock
        cutShortAt = null;
        void run();
      }, RETRY_AFTER);
    }
  };

  return Object.assign(run, {
    stop: () => {
      stopped = true;
      cancelRetry();
    },
  });
};
