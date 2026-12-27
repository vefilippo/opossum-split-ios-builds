import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import React, { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  type TextInputInstance,
  View,
} from 'react-native';
import { create } from 'zustand';

import { AddExpenseForm } from '@/components/add-expense/AddExpenseForm';
import { openDraft, savedAtOf } from '@/components/add-expense/draft';
import { getFormSnapshot } from '@/components/add-expense/formChanges';
import {
  type HeldItem,
  applyFreshCurrency,
  applyFreshGroup,
  followForm,
  groupToAskFor,
  holdForEditing,
  newestAfter,
  startForm,
  useSplitReview,
} from '@/components/add-expense/offlineForm';
import { useReceiptPhoto } from '@/components/add-expense/ReceiptRow';
import { useSaveExpense } from '@/components/add-expense/useSaveExpense';
import { NotOnPhone, OfflineNote } from '@/components/offline';
import { NoteBox } from '@/components/offline/NoteBox';
import { EmptyState, ModalHeader, Spinner, icons } from '@/components/ui';
import { api } from '@/lib/api';
import { goBackOr, useConfirmDiscard } from '@/lib/navigation';
import { useNotOnPhone } from '@/lib/offline/useNotOnPhone';
import { useOutbox } from '@/lib/offline/useOutbox';
import { useHasNoConnection, useIsOffline } from '@/lib/offline/useUpdatedAt';
import { getEditFormState, isCurrentForm, useAddExpenseStore } from '@/store/addExpenseStore';
import { colors, layout, spacing } from '@/theme/tokens';

// Refetching these would re-seed the form and wipe what the user entered, e.g. after switching apps.
const SEED_QUERY_OPTIONS = { refetchOnWindowFocus: false, refetchOnReconnect: false } as const;

/** A waiting item may have been refused for what changed since: ask again as it opens. */
const REFETCH_NOW = { staleTime: 0 } as const;

type SeedKey = 'group' | 'friend' | 'expense' | 'waiting';

/**
 * One add or edit form: the screen that opened it, the generation it belongs to, which requested
 * seeds have loaded, and the form once they all have (to tell whether it was changed).
 */
type FormSeeds = {
  owner: string;
  formKey: string;
  generation: number;
  seeded?: string;
  /** The waiting item it changes. */
  held: HeldItem | null;
} & Record<SeedKey, boolean>;

/** The open form's seeds. Kept outside React state: seeding syncs it with the form store. */
const useFormSeeds = create<{ form: FormSeeds | null }>()(() => ({ form: null }));
/** The form's fields and its typed rate, which `getFormSnapshot` leaves out. */
const getSnapshot = (state: ReturnType<typeof useAddExpenseStore.getState>) =>
  `${getFormSnapshot(state)}${state.fxManualRate ?? ''}`;
const isSeeded = (form: FormSeeds) => form.group && form.friend && form.expense && form.waiting;
const withSeededSnapshot = (form: FormSeeds | null) =>
  form && isSeeded(form) && undefined === form.seeded
    ? { ...form, seeded: getSnapshot(useAddExpenseStore.getState()) }
    : form;
const setForm = (update: (current: FormSeeds | null) => FormSeeds | null) =>
  useFormSeeds.setState((state) => ({ form: withSeededSnapshot(update(state.form)) }));

/**
 * Applies what the server answered after the form was filled from saved data. A form nobody
 * touched yet may be filled again, and then still counts as untouched.
 */
const applyFresh = (apply: (canRefill: boolean) => void) => {
  const { form } = useFormSeeds.getState();
  const isUntouched = form?.seeded === getSnapshot(useAddExpenseStore.getState());
  apply(isUntouched && !form?.held);
  if (isUntouched && !form?.held) {
    setForm((current) => current && { ...current, seeded: undefined });
  }
};

/**
 * Add/edit expense modal. Params match the web's /add: `friendId` or `groupId` to preselect who
 * it's with, `expenseId` to edit. `waitingKey` opens an expense that is still on this phone. A new
 * expense opens from saved data and never waits for the server. Seeding follows the web's
 * src/pages/add.tsx: each requested seed is applied once, to the form it was requested for.
 */
const AddExpense = () => {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{
    friendId?: string;
    groupId?: string;
    expenseId?: string;
    waitingKey?: string;
  }>();
  const groupId = parseInt(params.groupId ?? '', 10) || 0;
  const friendId = parseInt(params.friendId ?? '', 10) || 0;
  const expenseId = params.expenseId || undefined;
  const waitingKey = params.waitingKey || undefined;
  const isOffline = useIsOffline();
  const hasNoConnection = useHasNoConnection();
  const formKey = [expenseId, params.groupId, params.friendId, waitingKey]
    .map((value) => value ?? '')
    .join('|');

  const { selectGroup, setParticipants, resetState } = useAddExpenseStore((s) => s.actions);
  const currentUser = useAddExpenseStore((s) => s.currentUser);
  const meQuery = api.user.me.useQuery(undefined, {
    ...SEED_QUERY_OPTIONS,
    ...(waitingKey ? REFETCH_NOW : {}),
  });
  const me = meQuery.data;

  // Another add screen can mount before this one unmounts, e.g. "Add new" after an error.
  const owner = useId();
  const form = useFormSeeds((state) => state.form);
  const isCurrentKey = form?.owner === owner && form.formKey === formKey;
  const isFormReady = !!form && isCurrentKey && isSeeded(form);
  const held = isCurrentKey ? form.held : null;

  // Start from a clean form for every add or edit form, once we know who is adding it.
  useEffect(() => {
    if (!me) {
      return;
    }

    const user = {
      id: me.id,
      currency: me.currency,
      emailVerified: null,
      deletedAt: null,
      createdAt: null,
      isDemo: false,
      name: me.name ?? null,
      email: me.email ?? null,
      image: me.image ?? null,
    };
    startForm(user, meQuery.dataUpdatedAt);
    const nextHeld = waitingKey ? holdForEditing(useOutbox.getState(), waitingKey) : null;
    const isOpened = !!nextHeld && openDraft(nextHeld.item.draft);
    useReceiptPhoto.getState().set(isOpened ? nextHeld.item.photo : null);
    setForm(() => ({
      owner,
      formKey,
      generation: useAddExpenseStore.getState().formGeneration,
      group: !groupId,
      friend: !friendId,
      expense: !expenseId,
      waiting: !waitingKey || isOpened,
      held: nextHeld,
    }));
    return () => nextHeld?.done();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formKey, me?.id]);

  useEffect(
    () => () => {
      if (useFormSeeds.getState().form?.owner !== owner) {
        return;
      }

      resetState();
      useReceiptPhoto.getState().set(null);
      setForm(() => null);
    },
    [owner, resetState],
  );

  useEffect(() => followForm(), []);

  const canSeed = (key: SeedKey) =>
    !!form && isCurrentKey && !form[key] && isCurrentForm(form.generation) && !!currentUser;
  const markSeeded = (key: SeedKey) =>
    setForm((current) =>
      current?.owner === owner && current.formKey === formKey
        ? { ...current, [key]: true }
        : current,
    );

  // A waiting expense has its group in its draft, and one chosen in the picker comes from a list
  // that may be old: only what changed in it since is needed
  const pickedGroupId = useAddExpenseStore((s) => s.group?.id);
  const shownGroupId = groupToAskFor({
    isEdit: !!expenseId,
    isReady: isFormReady,
    openedWith: groupId || (held?.item.summary.groupId ?? 0),
    picked: pickedGroupId,
  });
  const groupQuery = api.group.getGroupDetails.useQuery(
    { groupId: shownGroupId },
    {
      enabled: !!shownGroupId,
      ...SEED_QUERY_OPTIONS,
      ...(waitingKey || shownGroupId !== groupId ? REFETCH_NOW : {}),
    },
  );
  const friendQuery = api.user.getFriend.useQuery(
    { friendId },
    { enabled: !!friendId, ...SEED_QUERY_OPTIONS },
  );
  const expenseQuery = api.user.getExpenseDetails.useQuery(
    { expenseId: expenseId ?? '' },
    {
      enabled: !!expenseId,
      ...SEED_QUERY_OPTIONS,
      refetchOnMount: 'always',
      refetchOnReconnect: !isFormReady,
    },
  );
  // Filled from an older answer, saving would undo what someone else changed since
  const freshExpense =
    expenseQuery.isFetchedAfterMount && !expenseQuery.isError ? expenseQuery.data : undefined;

  // Never opened on this phone, but in the lists it has: enough for a new expense
  const groupsQuery = api.group.getAllGroups.useQuery(undefined, { enabled: false });
  const listedGroup = groupsQuery.data?.find((entry) => entry.groupId === shownGroupId)?.group;
  const friends = api.user.getFriends.useQuery(undefined, { enabled: false }).data;
  const groupSeed = undefined === groupQuery.data ? listedGroup : groupQuery.data;
  const friendSeed =
    undefined === friendQuery.data
      ? friends?.find((friend) => friend.id === friendId)
      : friendQuery.data;

  const hasSeedError =
    (meQuery.isError && !me) ||
    (!!groupId && (null === groupSeed || (groupQuery.isError && !groupSeed))) ||
    (!!friendId && (null === friendSeed || (friendQuery.isError && !friendSeed))) ||
    (!!expenseId && expenseQuery.isError) ||
    (isCurrentKey && !form.waiting);

  /** The waiting item was sent, or is being sent, before it could be opened. */
  const isTooLate = !!waitingKey && isCurrentKey && !held;
  const isStillListed = useOutbox((state) => state.items.some((item) => waitingKey === item.key));

  const isMeMissing = useNotOnPhone(meQuery);
  const isGroupMissing = useNotOnPhone(groupQuery) && !groupSeed;
  const isFriendMissing = useNotOnPhone(friendQuery) && !friendSeed;
  const isNotOnPhone =
    isMeMissing || (!!groupId && isGroupMissing) || (!!friendId && isFriendMissing);

  useEffect(() => {
    const group = groupSeed;
    if (!canSeed('group') || !currentUser || group?.id !== groupId) {
      return;
    }

    selectGroup(
      group,
      group.groupUsers.map((groupUser) => groupUser.user),
    );
    useAddExpenseStore.setState({ showFriends: false });
    markSeeded('group');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, groupSeed, currentUser]);

  useEffect(() => {
    const friend = friendSeed;
    if (!canSeed('friend') || !currentUser || friend?.id !== friendId) {
      return;
    }

    setParticipants([currentUser, friend]);
    useAddExpenseStore.setState({ showFriends: false });
    markSeeded('friend');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, friendSeed, currentUser]);

  useEffect(() => {
    const expense = freshExpense;
    if (!canSeed('expense') || !expense || expense.id !== expenseId) {
      return;
    }

    useAddExpenseStore.setState(getEditFormState(expense));
    markSeeded('expense');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, freshExpense, currentUser]);

  const isReady = !!currentUser && isFormReady;

  // A waiting item takes what became known since it was saved, also before it was opened
  const freshGroup = held
    ? newestAfter(savedAtOf(held.item.draft), [
        {
          data: groupQuery.data ?? undefined,
          at: groupQuery.dataUpdatedAt,
          isNew: groupQuery.isFetchedAfterMount && !groupQuery.isError,
        },
        { data: listedGroup, at: groupsQuery.dataUpdatedAt },
      ])
    : groupQuery.isFetchedAfterMount && !groupQuery.isError
      ? groupQuery.data
      : undefined;
  useEffect(() => {
    if (isReady && !expenseId && freshGroup) {
      const members = freshGroup.groupUsers.map((groupUser) => groupUser.user);
      applyFresh((canRefill) => applyFreshGroup(freshGroup, members, canRefill));
    }
  }, [isReady, expenseId, freshGroup]);

  const mainCurrency = me?.currency;
  const mainCurrencyAt = meQuery.dataUpdatedAt;
  useEffect(() => {
    if (isReady && mainCurrency) {
      applyFresh((canRefill) => applyFreshCurrency(mainCurrency, canRefill, mainCurrencyAt));
    }
  }, [isReady, mainCurrency, mainCurrencyAt]);

  const snapshot = useAddExpenseStore(getSnapshot);
  const photoUri = useReceiptPhoto((state) => state.photo?.uri);
  const [isSaving, setIsSaving] = useState(false);
  const needsSplitReview = useSplitReview((state) => state.needed);
  // Once Save was tapped, closing the form doesn't stop it: asking to discard would be untrue
  const allowClose = useConfirmDiscard(
    isReady && !isSaving && (snapshot !== form.seeded || photoUri !== held?.item.photo?.uri),
  );
  const amountRef = useRef<TextInputInstance>(null);
  const descriptionRef = useRef<TextInputInstance>(null);
  const { save, isAmountTooLarge, isRateInvalid } = useSaveExpense(expenseId, {
    beforeClose: allowClose,
    onFocusField: (field) => {
      if ('amount' === field) {
        amountRef.current?.focus();
      } else if ('description' === field) {
        descriptionRef.current?.focus();
      }
    },
    held,
    setIsSaving,
  });

  const close = () => goBackOr();
  // Android's header is opaque, so only iOS content starts under it.
  const headerHeight = useHeaderHeight();
  const headerInset = 'ios' === Platform.OS ? headerHeight : 0;

  const content = (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: headerInset + spacing[2] }]}
      scrollIndicatorInsets={{ top: headerInset }}
      // Scrolls under the transparent header, and above the keyboard. The inset is set by hand:
      // the header turns transparent after the screen mounts (see below), and the automatic
      // inset would then leave the form scrolled down by the header's height.
      contentInsetAdjustmentBehavior="never"
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
    >
      {isReady ? (
        <>
          {isOffline && !expenseId ? <OfflineNote kind="expense" /> : null}
          {needsSplitReview ? (
            <NoteBox
              icon={icons.infoOutline}
              title={t('offline.refused.people_changed.title')}
              body={t('offline.refused.people_changed.body')}
              style={styles.note}
            />
          ) : null}
          <AddExpenseForm
            expenseId={expenseId}
            isAmountTooLarge={isAmountTooLarge}
            amountRef={amountRef}
            descriptionRef={descriptionRef}
          />
        </>
      ) : expenseId && (hasNoConnection || (isOffline && expenseQuery.isError)) ? (
        <EmptyState
          icon={icons.lock}
          title={t('offline.needs_connection')}
          description={t('offline.needs_connection_expense')}
        />
      ) : isNotOnPhone ? (
        <NotOnPhone />
      ) : isTooLate ? (
        // No "Add new" here: it would be entered twice
        <EmptyState
          icon={icons.infoOutline}
          title={isStillListed ? t('offline.sheet_check_title') : t('offline.already_sent')}
        />
      ) : hasSeedError ? (
        <EmptyState
          icon={icons.error}
          title={t('expense.form_error')}
          // Not for a waiting item: it would be entered twice
          actionLabel={waitingKey ? undefined : t('expense.add_new')}
          onAction={() => router.replace('/add')}
        />
      ) : (
        <View style={styles.loading}>
          <Spinner size="large" />
        </View>
      )}
    </ScrollView>
  );

  return (
    <>
      {'android' === Platform.OS ? (
        // Edge to edge, the window doesn't resize for the keyboard. iOS insets the scroll view.
        <KeyboardAvoidingView style={styles.fill} behavior="padding">
          {content}
        </KeyboardAvoidingView>
      ) : (
        content
      )}
      <Stack.Screen
        options={{
          title: expenseId || waitingKey ? t('expense.edit_title') : t('expense.add_title'),
          headerShadowVisible: false,
        }}
      />
      <ModalHeader
        onCancel={close}
        confirm={
          isReady
            ? {
                label: t('expense.save'),
                // Tappable to explain what's missing, except over a typed rate that isn't one:
                // the box already says so, and the website greys Save out then too.
                onPress: save,
                loading: isSaving,
                disabled: isRateInvalid,
              }
            : undefined
        }
      />
    </>
  );
};

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  screen: {
    flex: 1,
    backgroundColor: colors.groupedBackground,
  },
  content: {
    flexGrow: 1,
    paddingBottom: spacing[8],
  },
  note: {
    marginHorizontal: layout.sectionMargin,
    marginBottom: spacing[4],
  },
  loading: {
    alignItems: 'center',
    paddingTop: spacing[12] * 2,
  },
});

/** A waiting payment is changed where it was made. */
const AddScreen = () => {
  const { waitingKey } = useLocalSearchParams<{ waitingKey?: string }>();
  const isPayment = useOutbox((state) =>
    state.items.some((item) => waitingKey === item.key && 'payment' === item.kind),
  );
  return waitingKey && isPayment ? (
    <Redirect href={{ pathname: '/settle-up', params: { waitingKey } }} />
  ) : (
    <AddExpense />
  );
};

export default AddScreen;
