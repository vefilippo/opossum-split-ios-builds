/**
 * A new expense as the outbox keeps it: the request, what the lists show, and the form as it was,
 * to open it again. Pure, so tests pin it.
 */
import { type TFunction } from 'i18next';

import { toInteger } from '~/utils/numbers';

import { type NewItem, type OutboxPhoto, type OutboxSummary } from '@/lib/offline/types';
import { getFxSubmit, getFxTarget, useAddExpenseStore } from '@/store/addExpenseStore';

import { fxDayOf } from './fxPreview';
import { groupField, groupFieldLabel } from './groupFieldView';
import { buildExpenseRequest } from './payload';

type AddExpenseState = ReturnType<typeof useAddExpenseStore.getState>;

/** Raise it when the form can no longer be filled from an older draft. */
const VERSION = 1;

/** What the person entered. The rest is as `resetState` leaves it for a new expense. */
const FORM_FIELDS = [
  'amount',
  'amountStr',
  'description',
  'category',
  'currency',
  'currencyTouched',
  'fxManualRate',
  'group',
  'participants',
  'splitType',
  'splitTypeSource',
  'splitTouched',
  'manualSplit',
  'defaultSplitHint',
  'canSplitScreenClosed',
  'paidBy',
  'payers',
  'expenseDate',
  'recurrence',
  'fileKey',
  'showFriends',
] as const satisfies (keyof AddExpenseState)[];

type ExpenseDraft = {
  version: typeof VERSION;
  /** The currency it converted into, which a typed rate belongs to. */
  target: string;
  /** Milliseconds since 1970: what the server answered later is newer than the form. */
  savedAt: number;
  form: Pick<AddExpenseState, (typeof FORM_FIELDS)[number]>;
};

/** The group's own fields: its members come along in some answers, and the form has them already. */
const withoutMembers = (group: AddExpenseState['group']) => {
  if (!group) {
    return undefined;
  }
  const copy: typeof group & { groupUsers?: unknown } = { ...group };
  delete copy.groupUsers;
  return copy;
};

export const toDraft = (state: AddExpenseState, now: Date): ExpenseDraft => ({
  version: VERSION,
  savedAt: now.getTime(),
  target: getFxTarget(state),
  form: {
    ...(Object.fromEntries(
      FORM_FIELDS.map((field) => [field, state[field]]),
    ) as ExpenseDraft['form']),
    group: withoutMembers(state.group),
  },
});

/** Null when it isn't a draft this form can read. */
export const fromDraft = (draft: unknown): ExpenseDraft | null => {
  const candidate = draft as Partial<ExpenseDraft> | null | undefined;
  return VERSION === candidate?.version &&
    Array.isArray(candidate.form?.participants) &&
    'string' === typeof candidate.target
    ? (candidate as ExpenseDraft)
    : null;
};

/** When the draft was saved; 0 when it can't be read. */
export const savedAtOf = (draft: unknown) => fromDraft(draft)?.savedAt ?? 0;

/** Fills the form, just reset, from a draft. False, changing nothing, when it can't be read. */
export const openDraft = (draft: unknown): boolean => {
  const saved = fromDraft(draft);
  if (!saved) {
    return false;
  }
  useAddExpenseStore.setState(saved.form);
  // The main currency may have changed since: the typed rate was for the old one
  if (saved.target !== getFxTarget(useAddExpenseStore.getState())) {
    useAddExpenseStore.getState().actions.setFxManualRate(null);
  }
  return true;
};

/** What the lists show of the form's expense. */
export const summaryOf = (
  state: AddExpenseState,
  me: { id: number },
  t: TFunction,
): OutboxSummary => {
  const { group, participants, paidBy, payers } = state;
  const others = participants.filter((participant) => participant.id !== me.id);
  const severalPaid = !!payers?.length;
  const day = fxDayOf(state.expenseDate);
  const { fx } = getFxSubmit(state, day);

  return {
    title: state.description.trim(),
    category: state.category,
    amountCents: Math.abs(toInteger(state.amount)),
    currency: state.currency,
    day,
    groupId: group?.id ?? null,
    groupName: group?.name ?? null,
    // With several people it is listed with the first; the name says there are more
    personId: group ? null : (others[0]?.id ?? null),
    personName:
      group || !others.length
        ? null
        : groupFieldLabel(
            groupField({ group, participants, currentUserId: me.id, isEditing: false }),
            (key, values) => String(t(key as never, values as never)),
          ),
    payerIsMe: !severalPaid && paidBy?.id === me.id,
    payerName: severalPaid
      ? t('droid.split_several_chip')
      : (paidBy?.name ?? paidBy?.email ?? null),
    splitType: state.splitType,
    needsRate: !!fx && undefined === fx.rate,
  };
};

/** What Save hands to the outbox. An untouched date becomes now: it may be sent much later. */
export const toNewItem = (
  form: AddExpenseState,
  {
    me,
    t,
    timeZone,
    photo,
    now,
  }: {
    me: { id: number };
    t: TFunction;
    timeZone: string;
    photo: OutboxPhoto | null;
    now: Date;
  },
): NewItem => {
  const state = { ...form, expenseDate: form.expenseDate ?? now };
  const input = buildExpenseRequest(state, undefined, timeZone, fxDayOf(state.expenseDate));
  return {
    kind: 'expense',
    request: 'groupId' in input ? { route: 'group', input } : { route: 'user', input },
    summary: summaryOf(state, me, t),
    photo,
    draft: toDraft(state, now),
  };
};
