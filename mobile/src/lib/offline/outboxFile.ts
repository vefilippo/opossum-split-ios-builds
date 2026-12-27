/** The outbox as text. Versioned: a newer app must load what an older one left waiting. */
import { parse, stringify } from 'superjson';

import { afterInterruption } from './outboxState';
import { type OutboxItem, type OutboxState } from './types';

export const OUTBOX_FILE = 'outbox.json';

const VERSION = 1;
const STATES: OutboxState[] = ['waiting', 'sending', 'unconfirmed', 'refused'];

const isObject = (value: unknown): value is Record<string, unknown> =>
  'object' === typeof value && null !== value;

/** Enough to list and send the item safely; the server checks the request itself. */
const isItem = (value: unknown): value is OutboxItem =>
  isObject(value) &&
  'string' === typeof value.key &&
  'number' === typeof value.userId &&
  'string' === typeof value.createdAt &&
  ('expense' === value.kind || 'payment' === value.kind) &&
  STATES.includes(value.state as OutboxState) &&
  'number' === typeof value.attempts &&
  (null === value.nextAttemptAt || 'number' === typeof value.nextAttemptAt) &&
  isObject(value.summary) &&
  (null === value.photo || (isObject(value.photo) && 'string' === typeof value.photo.uri)) &&
  isObject(value.request) &&
  ('group' === value.request.route || 'user' === value.request.route) &&
  isObject(value.request.input);

/**
 * Not ok: there is a file, but it can't be read. Never the same as having no items. `damaged`: some
 * items can't be read, and `items` holds the others.
 */
export const parseOutbox = (
  text: string | null,
): { ok: true; items: OutboxItem[]; damaged: boolean } | { ok: false } => {
  if (null === text) {
    return { ok: true, items: [], damaged: false };
  }
  try {
    const file = parse<unknown>(text);
    if (isObject(file) && VERSION === file.version && Array.isArray(file.items)) {
      const items = file.items.filter(isItem);
      return {
        ok: true,
        items: items.map(afterInterruption),
        damaged: items.length !== file.items.length,
      };
    }
  } catch {
    // Cut short or not ours: reported below
  }
  return { ok: false };
};

export const serializeOutbox = (items: OutboxItem[]) => stringify({ version: VERSION, items });
