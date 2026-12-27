/** Outbox items for the tests. */
import { type OutboxItem, type OutboxSummary } from './types';

export const makeItem = (
  item: Partial<OutboxItem> = {},
  summary: Partial<OutboxSummary> = {},
): OutboxItem => ({
  key: 'key-0000000000000001',
  userId: 7,
  createdAt: '2026-12-26T10:00:00.000Z',
  kind: 'expense',
  request: {
    route: 'user',
    input: {
      name: 'Dinner',
      category: 'food',
      amount: 36.5,
      splitType: 'EQUAL',
      currency: 'EUR',
      paidBy: 7,
      participants: [
        { userId: 7, amount: 18.25 },
        { userId: 8, amount: -18.25 },
      ],
      expenseDate: new Date('2026-12-25T19:30:00.000Z'),
    },
  },
  summary: {
    title: 'Dinner',
    category: 'food',
    amountCents: 3650,
    currency: 'EUR',
    day: '2026-12-25',
    groupId: null,
    groupName: null,
    personId: null,
    personName: null,
    payerIsMe: true,
    payerName: null,
    splitType: 'EQUAL',
    needsRate: false,
    ...summary,
  },
  photo: null,
  draft: null,
  state: 'waiting',
  refusal: null,
  attempts: 0,
  nextAttemptAt: null,
  ...item,
});

export const makePhoto = (name = 'a.jpg') => ({
  uri: `file:///photos/${name}`,
  name,
  type: 'image/jpeg',
  size: 10,
});

/** A promise settled from outside, to stop a send half way. */
export const deferred = <T = void>() => {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
};

/** Lets everything that can go on without a timer do so. */
export const settled = () => new Promise<void>((resolve) => setImmediate(resolve));
