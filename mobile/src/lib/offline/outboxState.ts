/** The rules of the outbox list: what is shown where, what can be changed, what is sent when. */
import { type OutboxItem } from './types';

/** Changed or deleted too late: the server has it, so only the saved expense can be changed now. */
export class AlreadySentError extends Error {}

const MINUTE = 60_000;
const RETRY_PAUSES = [MINUTE / 2, 2 * MINUTE, 10 * MINUTE, 60 * MINUTE];
const LONGEST_PAUSE = 60 * MINUTE;

/** It may already be on the server, so it can't be changed or deleted until the server says. */
export const isLocked = (item: OutboxItem) =>
  'sending' === item.state || 'unconfirmed' === item.state;

const isRefused = (item: OutboxItem) => 'refused' === item.state;

/** Items that send themselves; the refused ones need the person and are counted apart. */
export const countWaiting = (items: OutboxItem[]) =>
  items.filter((item) => !isRefused(item)).length;

export const countRefused = (items: OutboxItem[]) => items.filter(isRefused).length;

export const itemsForGroup = (items: OutboxItem[], groupId: number) =>
  items.filter((item) => groupId === item.summary.groupId);

/** Expenses outside groups with this friend, and every payment with them. */
export const itemsForFriend = (items: OutboxItem[], friendId: number) =>
  items.filter((item) => friendId === item.summary.personId);

/** Payments with this person that are still to be sent, in the group or (null) outside groups. */
export const paymentsWith = (items: OutboxItem[], personId: number, groupId: number | null) =>
  items.filter(
    (item) =>
      'payment' === item.kind &&
      !isRefused(item) &&
      personId === item.summary.personId &&
      groupId === item.summary.groupId,
  );

/** When to try again by itself after this many failed attempts. */
export const retryAt = (attempts: number, now: number) =>
  now + (RETRY_PAUSES[attempts - 1] ?? LONGEST_PAUSE);

/** Its pause is over. One longer than any we set means the phone's clock was changed: ignore it. */
export const isDue = ({ nextAttemptAt }: OutboxItem, now: number) =>
  null === nextAttemptAt || nextAttemptAt <= now || nextAttemptAt - now > LONGEST_PAUSE;

/**
 * An item found as `sending` with no request under way: its answer is lost. Unless its photo has no
 * key yet: the photo goes first, so the item itself was never sent.
 */
export const afterInterruption = (item: OutboxItem): OutboxItem => {
  if ('sending' !== item.state) {
    return item;
  }
  return { ...item, state: item.photo && !item.photo.fileKey ? 'waiting' : 'unconfirmed' };
};
