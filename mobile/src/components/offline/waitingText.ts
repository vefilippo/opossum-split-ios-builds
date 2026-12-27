/**
 * What a waiting item says about itself in the lists, its sheet and the notices (phase C,
 * mockups/C-offline). Kept free of React Native so every text can be tested.
 */
import { type TFunction } from 'i18next';

import { formatShortDate, toDateInputValue } from '~/utils/dates';

import { formatMoney } from '@/lib/money';
import { type OutboxItem, type RefusalCode } from '@/lib/offline/types';

export type WaitingText = {
  title: string;
  /** "Weekend a Londra · 13 dic · con foto". */
  details: string;
  /** The state in words. */
  state: string;
  /** Why it was refused; null unless it was. */
  reason: string | null;
};

type TextOptions = {
  /** Off on the group's or friend's own page. */
  showGroup?: boolean;
  /** Only for tests. */
  now?: Date;
};

export type Notice = { title: string | null; body: string };

export type SheetAction = 'edit' | 'retry' | 'remove_photo' | 'delete' | 'close';

const SPLIT_KEYS = {
  EQUAL: 'droid.split_equal',
  EXACT: 'droid.split_exact',
  PERCENTAGE: 'droid.split_percent',
  SHARE: 'droid.split_shares',
  ADJUSTMENT: 'expense.split_short.ADJUSTMENT',
} as const;

const isPayment = (item: OutboxItem) => 'payment' === item.kind;

/** The amount as it was typed, always without a sign: it isn't in the balances yet. */
export const waitingAmount = ({ summary }: OutboxItem, lang: string) =>
  formatMoney(summary.amountCents, summary.currency, lang);

/** Noon, so the day never moves with the time zone. */
const dayText = (day: string, lang: string, now?: Date) => {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number);
  return formatShortDate(new Date(year, month - 1, date, 12), now, lang);
};

const titleOf = (item: OutboxItem, t: TFunction) => {
  const { title, personName, payerIsMe } = item.summary;
  if (!isPayment(item) || !personName) {
    return title;
  }
  return payerIsMe
    ? t('offline.payment_to', { name: personName })
    : t('offline.payment_from', { name: personName });
};

/** The friend of an expense outside groups. A payment's title already names the person. */
const friendOf = (item: OutboxItem) =>
  null === item.summary.groupId && !isPayment(item) ? item.summary.personName : null;

const detailsOf = (
  item: OutboxItem,
  t: TFunction,
  lang: string,
  { showGroup = true, now }: TextOptions,
) => {
  const { summary, state, photo } = item;
  // Being sent or refused, "when it's sent" would no longer be true
  const rateLater = summary.needsRate && ('waiting' === state || 'unconfirmed' === state);
  return [
    showGroup ? (summary.groupName ?? friendOf(item)) : null,
    dayText(summary.day, lang, now),
    rateLater ? t('offline.rate_later') : null,
    photo ? t('offline.with_photo') : null,
  ].filter((part) => null !== part);
};

const stateOf = (item: OutboxItem, t: TFunction) =>
  'refused' === item.state && isPayment(item)
    ? t('offline.state.refused_payment')
    : t(`offline.state.${item.state}`);

const refusalNotice = (item: OutboxItem, t: TFunction): { title: string; body: string } => {
  const payment = isPayment(item);
  const group = item.summary.groupName;
  const code: RefusalCode = item.refusal ?? 'other';

  if ('photo' === code) {
    return { title: t('offline.refused.photo.title'), body: t('offline.refused.photo.body') };
  }
  // Two titles name the group: without its name, the general title
  const unnamed = !group && ('not_member' === code || 'archived' === code);
  // A payment's own body still says what to do; an expense's needs the general one
  if ('other' === code || (unnamed && !payment)) {
    return payment
      ? {
          title: t('offline.refused.other.title_payment'),
          body: t('offline.refused.other.body_payment'),
        }
      : { title: t('offline.refused.other.title'), body: t('offline.refused.other.body') };
  }
  return {
    title: unnamed
      ? t('offline.refused.other.title_payment')
      : t(`offline.refused.${code}.title`, { group: group ?? '' }),
    body: payment ? t(`offline.refused.${code}.body_payment`) : t(`offline.refused.${code}.body`),
  };
};

export const waitingText = (
  item: OutboxItem,
  t: TFunction,
  lang: string,
  options: TextOptions = {},
): WaitingText => ({
  title: titleOf(item, t),
  details: detailsOf(item, t, lang, options).join(' · '),
  state: stateOf(item, t),
  reason: 'refused' === item.state ? refusalNotice(item, t).title : null,
});

/** The whole row for a screen reader. */
export const waitingLabel = (
  item: OutboxItem,
  t: TFunction,
  lang: string,
  options: TextOptions = {},
) => {
  const { title, state, reason } = waitingText(item, t, lang, options);
  return [
    title,
    waitingAmount(item, lang),
    state,
    ...detailsOf(item, t, lang, options),
    ...(reason ? [reason] : []),
  ].join(', ');
};

/** The box in the item's sheet: why it was refused, or what can still be done with it. */
export const sheetNotice = (item: OutboxItem, t: TFunction): Notice => {
  const payment = isPayment(item);
  switch (item.state) {
    case 'refused':
      return refusalNotice(item, t);
    case 'unconfirmed':
      return payment
        ? { title: t('offline.sheet_check_title_payment'), body: t('offline.sheet_check_payment') }
        : { title: t('offline.sheet_check_title'), body: t('offline.sheet_check') };
    case 'sending':
      return {
        title: null,
        body: payment ? t('offline.sheet_sending_payment') : t('offline.sheet_sending'),
      };
    case 'waiting':
      return {
        title: null,
        body: payment ? t('offline.sheet_waiting_payment') : t('offline.sheet_waiting'),
      };
  }
};

/** Refusals that no edit of a payment can fix: it is only between these people, in this group. */
const PAYMENT_NOT_EDITABLE: readonly (RefusalCode | null)[] = [
  'not_member',
  'archived',
  'people_changed',
];

/** The sheet's buttons, the most useful first. */
export const sheetActions = (
  item: OutboxItem,
  { canRemovePhoto = true }: { canRemovePhoto?: boolean } = {},
): SheetAction[] => {
  if ('sending' === item.state || 'unconfirmed' === item.state) {
    // It may already be on the server: nothing to change until the answer is known
    return ['close'];
  }
  if ('waiting' === item.state) {
    return ['edit', 'delete'];
  }
  if ('photo' === item.refusal) {
    return canRemovePhoto
      ? ['retry', 'remove_photo', 'edit', 'delete']
      : ['retry', 'edit', 'delete'];
  }
  return isPayment(item) && PAYMENT_NOT_EDITABLE.includes(item.refusal)
    ? ['retry', 'delete']
    : ['edit', 'retry', 'delete'];
};

/** The facts in the item's sheet. */
export const sheetRows = (item: OutboxItem, t: TFunction, lang: string) => {
  const { summary, photo } = item;
  const friend = friendOf(item);
  const payer = summary.payerIsMe ? t('expense.payer_you') : summary.payerName;
  const splitKey = isPayment(item)
    ? undefined
    : SPLIT_KEYS[summary.splitType as keyof typeof SPLIT_KEYS];

  return [
    ...(summary.groupName ? [{ label: t('offline.row_group'), value: summary.groupName }] : []),
    ...(friend ? [{ label: t('offline.row_person'), value: friend }] : []),
    { label: t('offline.row_date'), value: dayText(summary.day, lang) },
    ...(payer ? [{ label: t('offline.row_paid'), value: payer }] : []),
    ...(splitKey ? [{ label: t('offline.row_split'), value: t(splitKey) }] : []),
    ...(photo ? [{ label: t('offline.row_photo'), value: t('offline.photo_value') }] : []),
  ];
};

export type WaitingCounts = {
  waiting: number;
  refused: number;
  /** With a single refused item, says "1 expense" or "1 payment" instead of "1 item". */
  refusedKind?: OutboxItem['kind'];
};

/** The row on Balances; what needs fixing comes before what only waits. Null with neither. */
export const summaryText = ({ waiting, refused, refusedKind }: WaitingCounts, t: TFunction) => {
  if (1 === refused && 'payment' === refusedKind) {
    return { title: t('offline.fix_payment'), body: t('offline.fix_sub_payment') };
  }
  if (0 < refused) {
    return {
      title:
        1 === refused && 'expense' === refusedKind
          ? t('offline.fix_expense')
          : t('offline.fix', { count: refused }),
      body: t('offline.fix_sub', { count: refused }),
    };
  }
  return 0 < waiting
    ? { title: t('offline.waiting', { count: waiting }), body: t('offline.waiting_sub') }
    : null;
};

/** Settle up: a payment with the same person is already waiting, or was refused. */
export const paymentNotice = (
  item: OutboxItem,
  t: TFunction,
  lang: string,
  now = new Date(),
): Notice => {
  const { personName, payerIsMe } = item.summary;
  const amount = waitingAmount(item, lang);
  const recorded = new Date(item.createdAt);
  const isRefused = 'refused' === item.state;
  const key = isRefused ? 'settle_refused' : 'settle_waiting';
  return {
    title: personName
      ? t(`offline.${key}_${payerIsMe ? 'to' : 'from'}`, { name: personName })
      : titleOf(item, t),
    body: isRefused
      ? t('offline.settle_refused', { amount })
      : toDateInputValue(recorded) === toDateInputValue(now)
        ? t('offline.settle_waiting_today', { amount })
        : t('offline.settle_waiting_on', { amount, date: formatShortDate(recorded, now, lang) }),
  };
};
