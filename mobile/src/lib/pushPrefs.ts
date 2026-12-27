/**
 * The four notification switches of a phone (B3a, B1 call 22): which kinds this device turned
 * off. Saved on the phone and sent to the server with the token; the server skips muted kinds.
 */
import type { PushChannel } from '../../modules/opossum-push';

export type { PushChannel };

/** In the Notifications screen's order. */
export const CHANNELS: readonly PushChannel[] = ['expenses', 'repeating', 'payments', 'groups', 'feedback'];

/**
 * The app used to have one on/off: whoever had turned it off starts with every switch off. A list
 * already saved wins.
 */
export const migrateOptOut = (optedOut: boolean, muted: PushChannel[] | null): PushChannel[] =>
  muted ?? (optedOut ? [...CHANNELS] : []);

/** Turns one kind on or off. */
export const toggleChannel = (
  muted: PushChannel[],
  channel: PushChannel,
  on: boolean,
): PushChannel[] => CHANNELS.filter((c) => (c === channel ? !on : muted.includes(c)));

/**
 * Changes one switch: the server first, then the phone, so a change the server refused is not
 * applied later behind the person's back (B3a final review).
 */
export const applyChannelChange = async (
  muted: PushChannel[],
  channel: PushChannel,
  on: boolean,
  send: (next: PushChannel[]) => Promise<unknown>,
  save: (next: PushChannel[]) => Promise<unknown>,
): Promise<PushChannel[]> => {
  const next = toggleChannel(muted, channel, on);
  await send(next);
  await save(next);
  return next;
};
