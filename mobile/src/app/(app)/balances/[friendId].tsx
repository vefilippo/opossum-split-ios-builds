import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, SectionList, StyleSheet, View } from 'react-native';

import { isNewMonth } from '~/utils/dates';
import { getNetWithFriend, hasShareWithFriend } from '~/utils/expenseLabels';
import { getSettleableCurrencies } from '~/utils/settleUp';

import {
  EXPENSE_ICON_SIZE,
  ExpenseListItem,
  MonthHeader,
  useCurrentUser,
} from '@/components/expense';
import { ExpenseSearchBar } from '@/components/expense/ExpenseSearchBar';
import { NoMatchingExpenses } from '@/components/expense/NoMatchingExpenses';
import { useExpenseSearch } from '@/components/expense/useExpenseSearch';
import { buildFriendExpensesCsv, shareCsv } from '@/components/friend/exportCsv';
import { BalanceBreakdown, FriendSummary } from '@/components/friend/FriendSummary';
import {
  NotOnPhone,
  UpdatedLine,
  WaitingItems,
  isLoadError,
  oldestUpdate,
  useWaitingSheet,
} from '@/components/offline';
import {
  EmptyState,
  FullScreenSpinner,
  HeaderActions,
  QuickActions,
  Screen,
  SectionCell,
  icons,
  rowInset,
  toast,
} from '@/components/ui';
import { api } from '@/lib/api';
import { confirmAction, showMessage } from '@/lib/dialogs';
import { goBackOr } from '@/lib/navigation';
import { itemsForFriend } from '@/lib/offline/outboxState';
import { useNeedsConnection } from '@/lib/offline/useNeedsConnection';
import { useNotOnPhone } from '@/lib/offline/useNotOnPhone';
import { useOutbox } from '@/lib/offline/useOutbox';
import { useIsOffline, useUpdatedLabel } from '@/lib/offline/useUpdatedAt';
import { colors, spacing } from '@/theme/tokens';
import { useKeyboardInset } from '@/lib/useKeyboardInset';

/** Port of the web's src/pages/balances/[friendId].tsx. */
const FriendBalance = () => {
  const keyboardInset = useKeyboardInset();
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ friendId: string }>();
  const friendId = Number(params.friendId);
  const enabled = Number.isInteger(friendId) && 0 < friendId;
  const currentUser = useCurrentUser();
  const utils = api.useUtils();

  const friendQuery = api.user.getFriend.useQuery({ friendId }, { enabled });
  const expensesQuery = api.user.getExpensesWithFriend.useQuery({ friendId }, { enabled });
  const balancesQuery = api.user.getBalancesWithFriend.useQuery({ friendId }, { enabled });
  const breakdownQuery = api.user.getBalanceBreakdownWithFriend.useQuery({ friendId }, { enabled });
  const deleteFriendMutation = api.user.deleteFriend.useMutation();
  const { disabled: noConnection, reason } = useNeedsConnection();
  const offline = useIsOffline();
  const friendNotOnPhone = useNotOnPhone(friendQuery);
  const expensesNotOnPhone = useNotOnPhone(expensesQuery);
  const balancesNotOnPhone = useNotOnPhone(balancesQuery);
  const breakdownNotOnPhone = useNotOnPhone(breakdownQuery);
  const updated = useUpdatedLabel(
    oldestUpdate(friendQuery, expensesQuery, balancesQuery, breakdownQuery),
    friendQuery.isError || expensesQuery.isError || balancesQuery.isError || breakdownQuery.isError,
  );
  const items = useOutbox((state) => state.items);
  const waiting = useMemo(() => itemsForFriend(items, friendId), [items, friendId]);
  const { open: openWaiting, sheet: waitingSheet } = useWaitingSheet();

  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);

  const friend = friendQuery.data;
  const friendName = friend?.name ?? friend?.email ?? '';
  const expenses = useMemo(() => expensesQuery.data ?? [], [expensesQuery.data]);
  const balances = balancesQuery.data ?? [];
  // The export keeps every expense; the list skips those where neither owes the other anything.
  const listedExpenses = useMemo(
    () =>
      currentUser
        ? expenses.filter((expense) => hasShareWithFriend(expense, currentUser.id, friendId))
        : [],
    [currentUser, expenses, friendId],
  );
  // The website's search: "You" or the friend's name for who paid, and the group
  const getExpenseOtherText = useCallback(
    (expense: (typeof listedExpenses)[number]) => [
      expense.paidBy === currentUser?.id ? t('web.search.you') : friendName,
      expense.group?.name,
    ],
    [currentUser?.id, t, friendName],
  );
  const expenseSearch = useExpenseSearch(listedExpenses, getExpenseOtherText);
  const shown = expenseSearch.filtered ?? listedExpenses;
  // One inset-grouped section per month, like a statement.
  const sections = useMemo(
    () =>
      shown.reduce<{ key: string; date: Date; data: typeof listedExpenses }[]>(
        (result, expense, index) => {
          const previous = shown[index - 1];
          const last = result[result.length - 1];

          if (!last || isNewMonth(expense.expenseDate, previous?.expenseDate)) {
            result.push({ key: expense.id, date: expense.expenseDate, data: [expense] });
          } else {
            last.data.push(expense);
          }

          return result;
        },
        [],
      ),
    [shown],
  );
  const canSettle = 0 < getSettleableCurrencies(breakdownQuery.data ?? []).length;

  const onRefresh = useCallback(() => {
    // It would wait for the connection
    if (noConnection) {
      return;
    }
    setRefreshing(true);
    void Promise.all([
      friendQuery.refetch(),
      expensesQuery.refetch(),
      balancesQuery.refetch(),
      breakdownQuery.refetch(),
    ]).finally(() => setRefreshing(false));
  }, [friendQuery, expensesQuery, balancesQuery, breakdownQuery, noConnection]);

  const removeFriend = useCallback(async () => {
    try {
      await deleteFriendMutation.mutateAsync({ friendId });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('balances.friend.remove_failed'));
      return;
    }

    toast.success(t('balances.friend.removed', { name: friendName }));
    utils.user.invalidate().catch(console.error);
    goBackOr();
  }, [deleteFriendMutation, friendId, friendName, t, utils]);

  const confirmRemove = useCallback(() => {
    // Same rule as the server: only friends without outstanding balances can be removed.
    if (balances.length) {
      showMessage(
        t('balances.friend.remove_blocked_title'),
        t('balances.friend.remove_blocked'),
        t('balances.ok'),
      );
      return;
    }

    confirmAction({
      title: t('balances.friend.remove_confirm_title'),
      message: t('balances.friend.remove_confirm', { name: friendName }),
      confirmLabel: t('balances.friend.remove_action'),
      cancelLabel: t('common.cancel'),
      destructive: true,
      onConfirm: () => void removeFriend(),
    });
  }, [balances.length, friendName, removeFriend, t]);

  const exportExpenses = useCallback(async () => {
    if (!currentUser) {
      return;
    }

    setExporting(true);
    try {
      const csv = buildFriendExpensesCsv({
        expenses,
        currentUserId: currentUser.id,
        friendId,
        friendName,
      });
      const shared = await shareCsv(
        csv,
        t('balances.friend.export_file_name', { name: friendName }),
        t('balances.friend.export_title', { name: friendName }),
      );
      if (!shared) {
        toast.error(t('balances.friend.export_unavailable'));
      }
    } catch (error) {
      console.error(error);
      toast.error(t('balances.friend.export_failed'));
    } finally {
      setExporting(false);
    }
  }, [currentUser, expenses, friendId, friendName, t]);

  const header = (
    <>
      <Stack.Screen options={{ title: friendName || t('screens.friend_balance') }} />
      {friend ? (
        <HeaderActions
          actions={[
            {
              label: t('common.more'),
              icon: icons.more,
              loading: deleteFriendMutation.isLoading,
              menu: [
                {
                  label: t('balances.friend.remove'),
                  icon: icons.trash,
                  destructive: true,
                  disabled: noConnection,
                  hint: reason,
                  onPress: confirmRemove,
                },
              ],
            },
          ]}
        />
      ) : null}
    </>
  );

  // Above the saved expenses, never among them: they aren't in any total yet
  const waitingSection = (
    <WaitingItems
      items={waiting}
      title={t('offline.title')}
      showGroup={false}
      onOpen={openWaiting}
      style={styles.waiting}
    />
  );

  if (friendNotOnPhone) {
    return (
      <>
        {header}
        <Screen edges={[]} background="grouped" padded={false} scroll>
          {waitingSection}
          <NotOnPhone />
        </Screen>
        {waitingSheet}
      </>
    );
  }

  const isLoading =
    friendQuery.isLoading ||
    (expensesQuery.isLoading && !expensesNotOnPhone) ||
    (balancesQuery.isLoading && !balancesNotOnPhone) ||
    !currentUser;

  if (!enabled || (!isLoading && !friendQuery.isError && !friend)) {
    return (
      <Screen edges={[]} background="grouped">
        {header}
        <EmptyState
          icon={icons.personMissing}
          title={t('balances.friend.not_found')}
          description={t('balances.friend.not_found_description')}
        />
      </Screen>
    );
  }

  // An answer already here stays on screen when asking again fails
  const failed = [
    friendQuery,
    ...(expensesNotOnPhone ? [] : [expensesQuery]),
    ...(balancesNotOnPhone ? [] : [balancesQuery]),
  ].find((query) => query.isError && undefined === query.data);
  if (failed) {
    return (
      <Screen edges={[]} background="grouped">
        {header}
        <EmptyState
          icon={icons.error}
          title={t('balances.friend.load_error')}
          description={failed.error?.message}
          actionLabel={t('common.retry')}
          onAction={onRefresh}
        />
      </Screen>
    );
  }

  if (isLoading || !friend || !currentUser) {
    return (
      <>
        {header}
        <FullScreenSpinner grouped />
      </>
    );
  }

  return (
    <>
      {header}
      <SectionList
        style={styles.list}
        sections={sections}
        keyExtractor={(expense) => expense.id}
        // Scrolls under the transparent header.
        contentInsetAdjustmentBehavior="automatic"
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => <MonthHeader date={section.date} />}
        renderItem={({ item, index, section }) => (
          <SectionCell
            first={0 === index}
            last={index === section.data.length - 1}
            separatorInset={rowInset(EXPENSE_ICON_SIZE)}
          >
            <ExpenseListItem
              expense={item}
              currentUserId={currentUser.id}
              paidBy={item.paidBy === currentUser.id ? currentUser : friend}
              payers={item.payers}
              groupName={item.group?.name}
              net={getNetWithFriend(item, currentUser.id, friendId)}
            />
          </SectionCell>
        )}
        ListHeaderComponent={
          <View style={styles.header}>
            <UpdatedLine label={updated} />
            <FriendSummary friend={friend} balances={balancesQuery.data} />
            <View style={styles.actions}>
              <QuickActions
                actions={[
                  {
                    label: t('balances.friend.settle_up'),
                    icon: icons.settle,
                    disabled: !canSettle,
                    onPress: () =>
                      router.push({
                        pathname: '/settle-up',
                        params: { friendId: String(friendId) },
                      }),
                  },
                  {
                    label: t('balances.friend.add_expense'),
                    icon: icons.add,
                    onPress: () =>
                      router.push({ pathname: '/add', params: { friendId: String(friendId) } }),
                  },
                  {
                    label: t('balances.friend.export'),
                    icon: icons.export,
                    disabled: !expenses.length,
                    loading: exporting,
                    onPress: () => void exportExpenses(),
                  },
                ]}
              />
            </View>
            {breakdownQuery.data ? <BalanceBreakdown breakdown={breakdownQuery.data} /> : null}
            {waitingSection}
            {/* Fetched ahead: the friend and what you can settle. The rest needs a visit online */}
            {expensesNotOnPhone || balancesNotOnPhone || breakdownNotOnPhone ? (
              <NotOnPhone />
            ) : null}
            {listedExpenses.length ? (
              <View style={styles.search}>
                <ExpenseSearchBar
                  key={expenseSearch.resetKey}
                  onChange={expenseSearch.setFilter}
                  options={expenseSearch.options}
                />
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          expenseSearch.isFiltering && listedExpenses.length ? (
            <NoMatchingExpenses onClear={expenseSearch.clear} />
          ) : isLoadError(expensesQuery, { offline }) && !expensesNotOnPhone ? (
            <EmptyState
              icon={icons.error}
              title={t('balances.friend.load_error')}
              description={expensesQuery.error?.message}
              actionLabel={t('common.retry')}
              onAction={onRefresh}
            />
          ) : // "No expenses" would deny the waiting ones above, or be a guess
          waiting.length || expensesNotOnPhone ? undefined : (
            <EmptyState
              icon={icons.receipt}
              title={t('balances.friend.no_expenses')}
              description={t('balances.friend.no_expenses_description', { name: friendName })}
            />
          )
        }
        // Android: the last search result can scroll above the keyboard (B2c-1 device finding)
        contentContainerStyle={[styles.content, { paddingBottom: spacing[12] + keyboardInset }]}
        refreshControl={
          <RefreshControl
            enabled={!noConnection}
            refreshing={refreshing && !noConnection}
            onRefresh={onRefresh}
          />
        }
      />
      {waitingSheet}
    </>
  );
};

const styles = StyleSheet.create({
  // The header's gap is enough
  waiting: {
    marginBottom: 0,
  },
  search: {
    paddingHorizontal: spacing[4],
  },
  list: {
    flex: 1,
    backgroundColor: colors.groupedBackground,
  },
  content: {
    paddingBottom: spacing[12],
  },
  header: {
    gap: spacing[5],
    paddingTop: spacing[2],
    paddingBottom: spacing[2],
  },
  actions: {
    paddingHorizontal: spacing[4],
  },
});

export default FriendBalance;
