/** The form's rules around saved data and waiting items, kept free of React so tests pin them. */
import { SplitType } from '@prisma/client';
import { create } from 'zustand';

import { type FxStatus } from '~/utils/fxStatus';

import { type OutboxItem } from '@/lib/offline/types';
import { getFxTarget, useAddExpenseStore } from '@/store/addExpenseStore';

import { type RateRule, convertsLater, withoutLostWait } from './rateLater';
import { freshCurrencyPatch, saveBlock } from './saveBlock';
import { getParticipantShare } from './splitStatus';

type AddExpenseState = ReturnType<typeof useAddExpenseStore.getState>;
type Actions = AddExpenseState['actions'];

/**
 * `saveBlock`, except that a rate the server can get later doesn't stop Save, and an edit doesn't
 * wait for one that isn't coming.
 */
export const rateBlocker = (status: FxStatus, rule: RateRule) =>
  !status.invalid && convertsLater(status, rule) ? null : saveBlock(withoutLostWait(status, rule));

/** The rows that invite someone new by email. */
export const inviteAccess = (isEmail: boolean, offline: boolean) => ({
  disabled: offline || !isEmail,
  reasonKey: offline ? ('offline.needs_connection_invite' as const) : undefined,
});

/** The expense now converts into another currency than the one its typed rate was for. */
export const isRateForAnotherTarget = (state: AddExpenseState, before: AddExpenseState) =>
  null !== state.fxManualRate &&
  state.fxManualRate === before.fxManualRate &&
  getFxTarget(state) !== getFxTarget(before);

/**
 * Someone with a share left the group: what the others typed is kept, but it was meant for one
 * more person, so Save asks to look at the split first.
 */
export const useSplitReview = create<{ needed: boolean }>()(() => ({ needed: false }));

/** Watches the open form. Returns how to stop. */
export const followForm = () =>
  useAddExpenseStore.subscribe((state, before) => {
    if (isRateForAnotherTarget(state, before)) {
      state.actions.setFxManualRate(null);
    }
    const splitOpened = state.splitScreenOpen && !before.splitScreenOpen;
    const isOtherGroup = state.group?.id !== before.group?.id;
    if (splitOpened || isOtherGroup || state.formGeneration !== before.formGeneration) {
      useSplitReview.setState({ needed: false });
    }
  });

/** When the remembered main currency last changed (Account, or a fresh answer). */
let rememberedAt = 0;
useAddExpenseStore.subscribe((state, before) => {
  if (state.preferredCurrency !== before.preferredCurrency) {
    rememberedAt = Date.now();
  }
});

/** A clean form for this person, in the main currency known last. */
export const startForm = (
  user: Parameters<Actions['setCurrentUser']>[0],
  /** When the server said so. */
  updatedAt: number,
) => {
  const { actions } = useAddExpenseStore.getState();
  actions.setCurrentUser(user);
  if (rememberedAt <= updatedAt) {
    actions.setPreferredCurrency(user.currency);
  }
  actions.resetState();
};

/**
 * The newest of the server's answers that came after `savedAt`. One fetched since the form opened
 * (`isNew`) always did: the clock may have been ahead at the save.
 */
export const newestAfter = <T>(
  savedAt: number,
  answers: { data: T | undefined; at: number; isNew?: boolean }[],
) =>
  answers
    .filter(({ data, at, isNew }) => undefined !== data && (isNew || savedAt < at))
    .sort((a, b) => Number(!!b.isNew) - Number(!!a.isNew) || b.at - a.at)[0]?.data;

/** The group whose current state the form needs, or 0. */
export const groupToAskFor = ({
  isEdit,
  isReady,
  openedWith,
  picked,
}: {
  isEdit: boolean;
  /** Filled in: before that, the store still has the form before. */
  isReady: boolean;
  /** From the link, or the waiting item's. */
  openedWith: number;
  picked: number | undefined;
}) => (isEdit || !isReady ? openedWith : (picked ?? 0));

/**
 * The form was filled from saved data, maybe weeks old, and the server has answered since. An
 * untouched form (`canRefill`) is filled again. Otherwise it only learns the group's currency, and
 * loses who has left the group: the server would refuse them. Who joined since isn't added.
 */
export const applyFreshGroup = (
  group: NonNullable<Parameters<Actions['setGroup']>[0]>,
  members: Parameters<Actions['selectGroup']>[1],
  canRefill: boolean,
) => {
  const state = useAddExpenseStore.getState();
  if (group.id !== state.group?.id || group === state.group) {
    return;
  }
  const hasLeft = ({ id }: { id: number }) =>
    id !== state.currentUser?.id && !members.some((member) => member.id === id);

  if (canRefill) {
    state.actions.selectGroup(group, members);
    return;
  }
  if (group.defaultCurrency !== state.group.defaultCurrency) {
    useAddExpenseStore.setState({
      group: { ...state.group, defaultCurrency: group.defaultCurrency },
    });
  }

  const leavers = state.participants.filter(hasLeft);
  leavers.forEach(({ id }) => state.actions.removeParticipant(id));
  if (!state.payers && state.paidBy && hasLeft(state.paidBy)) {
    // Nobody, rather than someone silently: Save asks who paid
    useAddExpenseStore.setState({ payers: [] });
  }
  const isFixedByOthers =
    SplitType.EQUAL === state.splitType || SplitType.SHARE === state.splitType;
  if (
    !isFixedByOthers &&
    leavers.some((p) => !!p.splitShare || 0 !== getParticipantShare(p, state.paidBy, state.amount))
  ) {
    useSplitReview.setState({ needed: true });
  }
};

/** The same for the main currency. A form already filled in keeps the currency it shows. */
export const applyFreshCurrency = (currency: string, canRefill: boolean, updatedAt: number) => {
  if (updatedAt < rememberedAt) {
    return;
  }
  const state = useAddExpenseStore.getState();
  const patch = freshCurrencyPatch(state, currency);
  if (patch) {
    const follows = canRefill && !state.group && !state.currencyTouched;
    useAddExpenseStore.setState({ ...patch, ...(follows ? { currency } : {}) });
  }
};

export type HeldItem = {
  item: OutboxItem;
  /** Lets it be sent again. Safe to call twice. */
  done: () => void;
};

/** Keeps a waiting item from being sent while it is open. Null when it's too late to change it. */
export const holdForEditing = (
  outbox: {
    items: OutboxItem[];
    hold: (key: string) => boolean;
    release: (key: string) => void;
    flush: (trigger: 'manual') => Promise<void>;
  },
  key: string,
): HeldItem | null => {
  const item = outbox.items.find((candidate) => key === candidate.key);
  if (!item || !outbox.hold(key)) {
    return null;
  }
  let open = true;
  return {
    item,
    done: () => {
      if (open) {
        open = false;
        outbox.release(key);
        // A connection that returned meanwhile skipped it
        void outbox.flush('manual');
      }
    },
  };
};
