/**
 * Offline (phase C): what the outbox holds. An item is a new expense or payment saved on this
 * phone; it leaves the list once the server has it. Types only, shared by every offline module.
 */
import { type RouterInputs } from '@/lib/api';

/**
 * waiting: to be sent. sending: the request is under way. unconfirmed: sent, but no answer came
 * back, so it may already be saved; it can't be changed until the server says. refused: the server
 * said no; the person has to change, delete or retry it.
 */
export type OutboxState = 'waiting' | 'sending' | 'unconfirmed' | 'refused';

/** Why the server refused an item, each with its own text (`offline.refused.*`). */
export type RefusalCode =
  | 'not_member'
  | 'archived'
  | 'people_changed'
  | 'currency_changed'
  | 'rate_needed'
  | 'photo'
  | 'other';

export type OutboxPhoto = {
  /** Our own copy, in the app's private storage. */
  uri: string;
  name: string;
  type: string;
  size: number;
  /** Set once it is uploaded, so a retry doesn't upload it again. */
  fileKey?: string;
};

/** What the lists show, so they never have to read the request. */
export type OutboxSummary = {
  title: string;
  category: string;
  /** Always positive. */
  amountCents: number;
  currency: string;
  /** The expense's day on the phone, YYYY-MM-DD. */
  day: string;
  groupId: number | null;
  groupName: string | null;
  /** The friend of an expense outside groups, or who a payment is with. */
  personId: number | null;
  personName: string | null;
  payerIsMe: boolean;
  payerName: string | null;
  splitType: string;
  /** In another currency, to be converted by the server when it is sent. */
  needsRate: boolean;
};

export type CreateRequest =
  | { route: 'group'; input: RouterInputs['group']['addOrEditExpense'] }
  | { route: 'user'; input: RouterInputs['user']['addOrEditExpense'] };

export type OutboxItem = {
  /** Sent as `clientKey`: chosen on the first save and never changed, so it is saved once. */
  key: string;
  /** Whose it is: only ever listed for, and sent as, this person. */
  userId: number;
  /** ISO time of the first save; items are sent oldest first. */
  createdAt: string;
  kind: 'expense' | 'payment';
  request: CreateRequest;
  summary: OutboxSummary;
  photo: OutboxPhoto | null;
  /** What the form needs to open the item again; only the form that wrote it reads it. */
  draft: unknown;
  state: OutboxState;
  refusal: RefusalCode | null;
  attempts: number;
  /** Not retried by itself before this time (ms since 1970). */
  nextAttemptAt: number | null;
};

/** What a form hands over; the outbox adds the rest. */
export type NewItem = Pick<OutboxItem, 'kind' | 'request' | 'summary' | 'photo' | 'draft'>;

/**
 * What came of saving a new item. A refused one is only in its form, unless the form was closed
 * meanwhile (`kept`): then it is in the list, with its photo.
 */
export type SaveOutcome =
  'saved' | 'waiting' | { refused: RefusalCode; message: string; kept?: true };
