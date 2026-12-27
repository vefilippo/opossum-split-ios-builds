import { Stack, router, useIsPreview } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Platform,
  RefreshControl,
  SectionList,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';

import { isNewMonth } from '~/utils/dates';
import { getNetForUser } from '~/utils/expenseLabels';

import {
  EXPENSE_ICON_SIZE,
  ExpenseListItem,
  MonthHeader,
  useCurrentUser,
} from '@/components/expense';
import { ExpenseSwipe } from '@/components/expense-detail/ExpenseSwipe';
import { ExpenseSearchBar } from '@/components/expense/ExpenseSearchBar';
import { NoMatchingExpenses } from '@/components/expense/NoMatchingExpenses';
import { useExpenseSearch } from '@/components/expense/useExpenseSearch';
import { ArchivedNotice } from '@/components/group/ArchivedNotice';
import { GroupStatsSheet } from '@/components/group/GroupStatsSheet';
import { GroupBalances } from '@/components/group/GroupSummary';
import { groupBalanceParts, yourFromBeforeCurrencies, yourRows } from '@/components/group/groupFx';
import { currencyInSentence } from '@/lib/fx/text';
import { NoMembers } from '@/components/group/NoMembers';
import { PouchCard } from '@/components/group/PouchCard';
import { buildGroupExpensesCsv, groupCsvFileName } from '@/components/group/groupCsv';
import { shareCsv } from '@/components/friend/exportCsv';
import { groupMenu } from '@/components/group/groupMenu';
import { pouchView } from '@/components/group/pouchView';
import { shareInviteLink } from '@/components/group/invite';
import {
  retryGroupQuery,
  useGroupDetails,
  useGroupIdParam,
} from '@/components/group/useGroupDetails';
import { useGroupExit } from '@/components/group/useGroupExit';
import {
  NotOnPhone,
  UpdatedLine,
  WaitingItems,
  isLoadError,
  oldestUpdate,
  useWaitingSheet,
} from '@/components/offline';
import {
  Avatar,
  EmptyState,
  Fab,
  FullScreenSpinner,
  HeaderActions,
  Screen,
  SectionCell,
  SectionHeader,
  Spinner,
  Text,
  Icon,
  icons,
  toast,
  useFabScroll,
  rowInset,
} from '@/components/ui';
import { formatMoney } from '@/lib/money';
import { androidRadii } from '@/theme/shapes';
import { type RouterOutputs, api } from '@/lib/api';
import { itemsForGroup } from '@/lib/offline/outboxState';
import { useNeedsConnection } from '@/lib/offline/useNeedsConnection';
import { useNotOnPhone } from '@/lib/offline/useNotOnPhone';
import { useOutbox } from '@/lib/offline/useOutbox';
import { useIsOffline, useUpdatedLabel } from '@/lib/offline/useUpdatedAt';
import { colors, spacing } from '@/theme/tokens';
import { useKeyboardInset } from '@/lib/useKeyboardInset';

type Expense = RouterOutputs['group']['getExpenses'][number];

/** A group's balances and expenses, like the web's src/pages/groups/[groupId].tsx. */
const GroupDetail = () => {
  const keyboardInset = useKeyboardInset();
  const { t, i18n } = useTranslation();
  const groupId = useGroupIdParam();
  const user = useCurrentUser();
  const [statsOpen, setStatsOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const { query: groupQuery, group, notFound } = useGroupDetails(groupId);
  const expensesQuery = api.group.getExpenses.useQuery(
    { groupId },
    { enabled: Number.isInteger(groupId), retry: retryGroupQuery },
  );
  const exit = useGroupExit(group, user?.id);
  const isAndroid = 'android' === Platform.OS;
  const fab = useFabScroll();
  const totalsQuery = api.group.getGroupTotals.useQuery(
    { groupId },
    { enabled: Number.isInteger(groupId) },
  );
  // A long-pressed row in the Groups tab shows this screen as a preview, which has no header.
  const isPreview = useIsPreview();
  const offline = useIsOffline();
  const { disabled: noConnection, reason } = useNeedsConnection();
  const groupNotOnPhone = useNotOnPhone(groupQuery);
  const expensesNotOnPhone = useNotOnPhone(expensesQuery);
  const updated = useUpdatedLabel(
    oldestUpdate(groupQuery, expensesQuery, totalsQuery),
    groupQuery.isError || expensesQuery.isError || totalsQuery.isError,
  );
  const items = useOutbox((state) => state.items);
  const waiting = useMemo(() => itemsForGroup(items, groupId), [items, groupId]);
  const { open: openWaiting, sheet: waitingSheet } = useWaitingSheet();

  const expenses = useMemo(() => expensesQuery.data ?? [], [expensesQuery.data]);
  // The website's search: the payer and everyone in the split are searchable too
  const getExpensePeople = useCallback(
    (expense: Expense) => [
      expense.paidByUser.name ?? expense.paidByUser.email,
      ...expense.expenseParticipants.map((p) => p.user.name ?? p.user.email),
    ],
    [],
  );
  const expenseSearch = useExpenseSearch(expensesQuery.data, getExpensePeople);
  const shown = expenseSearch.filtered ?? expenses;
  // One inset-grouped section per month, like a statement.
  const sections = useMemo(
    () =>
      shown.reduce<{ key: string; date: Date; data: Expense[] }[]>((result, expense, index) => {
        const previous = shown[index - 1];
        const last = result[result.length - 1];

        if (!last || isNewMonth(expense.expenseDate, previous?.expenseDate)) {
          result.push({ key: expense.id, date: expense.expenseDate, data: [expense] });
        } else {
          last.data.push(expense);
        }

        return result;
      }, []),
    [shown],
  );

  const onRefresh = useCallback(() => {
    // It would wait for the connection
    if (noConnection) {
      return;
    }
    setRefreshing(true);
    void Promise.all([
      groupQuery.refetch(),
      expensesQuery.refetch(),
      totalsQuery.refetch(),
    ]).finally(() => setRefreshing(false));
  }, [groupQuery, expensesQuery, totalsQuery, noConnection]);

  const params = { groupId: String(groupId) };

  // B1 call 15: the group's expenses as a CSV through the share sheet
  const exportExpenses = () => {
    if (!group || !user) {
      return;
    }
    const csv = buildGroupExpensesCsv({
      expenses,
      youId: user.id,
      groupCurrency: group.defaultCurrency,
      categoryOf: (key) =>
        String(t(`expense.categories.${key}` as never, { defaultValue: key } as never)),
    });
    shareCsv(csv, groupCsvFileName(group.name), t('droid.export_expenses')).catch(() =>
      toast.error(t('common.something_went_wrong')),
    );
  };

  const header = isPreview ? null : (
    <>
      <Stack.Screen options={{ title: group?.name ?? t('screens.group') }} />
      {group ? (
        <HeaderActions
          actions={[
            // B1 call 14: the invite link through Android's share sheet; iPhone has it in the menu
            ...(exit.isArchived || !isAndroid
              ? []
              : [
                  {
                    label: t('droid.share_invite'),
                    icon: icons.share,
                    disabled: noConnection,
                    onPress: () => void shareInviteLink(group, t),
                  },
                ]),
            {
              label: t('common.more'),
              icon: icons.more,
              loading: exit.loading,
              menu: (() => {
                const items = groupMenu({
                  archived: exit.isArchived,
                  exitKeys: exit.actions.map((action) => action.key),
                });
                const item = (key: (typeof items)[number]['key']) => {
                  switch (key) {
                    case 'details':
                      return {
                        label: t('web.group.menu_info'),
                        icon: icons.infoOutline,
                        onPress: () => router.push({ pathname: '/groups/[groupId]/info', params }),
                      };
                    case 'add_people':
                      return {
                        label: t('web.group.menu_members'),
                        icon: icons.groupAdd,
                        disabled: noConnection,
                        hint: reason,
                        onPress: () =>
                          router.push({ pathname: '/groups/[groupId]/add-members', params }),
                      };
                    case 'share':
                      return {
                        label: t('droid.share_invite'),
                        icon: icons.share,
                        disabled: noConnection,
                        hint: reason,
                        onPress: () => void shareInviteLink(group, t),
                      };
                    case 'stats':
                      return {
                        label: t('groups.stats'),
                        icon: icons.stats,
                        onPress: () => setStatsOpen(true),
                      };
                    case 'export':
                      return {
                        label: t('droid.export_expenses'),
                        icon: icons.export,
                        disabled: noConnection,
                        hint: reason,
                        onPress: exportExpenses,
                      };
                    default: {
                      const action = exit.actions.find((a) => a.key === key)!;
                      return {
                        label: action.label,
                        icon: action.icon,
                        destructive: action.destructive,
                        disabled: noConnection,
                        onPress: action.onPress,
                      };
                    }
                  }
                };
                const before = items.filter(
                  (entry) => !entry.divider && !exit.actions.some((a) => a.key === entry.key),
                );
                const after = items.filter((entry) =>
                  exit.actions.some((a) => a.key === entry.key),
                );
                return [
                  ...before.map((entry) => item(entry.key)).filter((entry) => null !== entry),
                  {
                    items: after.map((entry) => ({
                      ...item(entry.key)!,
                      hint: reason ?? (entry.hintKey ? t(entry.hintKey) : undefined),
                    })),
                  },
                ];
              })(),
            },
            ...(isAndroid || exit.isArchived
              ? []
              : [
                  {
                    label: t('balances.add_expense'),
                    icon: icons.add,
                    variant: 'prominent' as const,
                    onPress: () => router.push({ pathname: '/add', params }),
                  },
                ]),
          ]}
        />
      ) : null}
    </>
  );

  // Above the saved expenses, never among them: they aren't in any total yet
  const waitingSection = waiting.length ? (
    <View>
      {/* Android: as the title of the expenses below it */}
      {isAndroid ? <ListTitle style={styles.waitingTitle}>{t('offline.title')}</ListTitle> : null}
      <WaitingItems
        items={waiting}
        title={isAndroid ? undefined : t('offline.title')}
        showGroup={false}
        onOpen={openWaiting}
        style={styles.waiting}
      />
    </View>
  ) : null;

  if (groupNotOnPhone) {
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

  if (notFound || (!group && groupQuery.isError)) {
    return (
      <>
        {header}
        {/* What was added here is still on this phone, to change or delete */}
        <Screen edges={[]} background="grouped" padded={false} scroll>
          {waitingSection}
          <EmptyState
            icon={notFound ? icons.groups : icons.error}
            title={notFound ? t('groups.not_found') : t('groups.group_load_error')}
            description={notFound ? t('groups.not_found_description') : groupQuery.error?.message}
            actionLabel={notFound ? undefined : t('common.retry')}
            onAction={notFound ? undefined : onRefresh}
          />
        </Screen>
        {waitingSheet}
      </>
    );
  }

  if (!group || !user) {
    return (
      <>
        {header}
        <FullScreenSpinner grouped />
      </>
    );
  }

  const members = group.groupUsers.map((groupUser) => groupUser.user);
  const hasNoMembers =
    !exit.isArchived && 1 === group.groupUsers.length && !!expensesQuery.data && !expenses.length;

  // In the group's currency, and what is left from before it had one (0.8, never converted)
  const balances = groupBalanceParts(group.groupBalances, group.defaultCurrency);
  // Only your own, in words, as the website: "From before, in pounds"
  const fromBeforeCurrencies = yourFromBeforeCurrencies(balances.fromBefore, user.id);

  const pouch = pouchView({
    groupBalances: group.groupBalances,
    memberIds: members.map((member) => member.id),
    youId: user.id,
    defaultCurrency: group.defaultCurrency,
    expenseCount: expenses.length,
  });
  const fromBeforeBox = fromBeforeCurrencies.length ? (
    <GroupBalances
      userId={user.id}
      // Only yours: the pouch's member lines already show everyone else's (as on the website)
      groupBalances={yourRows(balances.fromBefore, user.id)}
      members={members}
      fromBefore={{
        title: t('fx.group.before.title', {
          cur: fromBeforeCurrencies
            .map((code) =>
              currencyInSentence(code, {
                exists: (key) => i18n.exists(key),
                t: (key) => String(t(key as never)),
              }),
            )
            .join(', '),
        }),
        body: t('fx.group.before.body'),
      }}
    />
  ) : null;
  const spent = (totalsQuery.data ?? [])
    .filter((total) => null != total._sum.amount)
    .map((total) => formatMoney(total._sum.amount ?? 0, total.currency))
    .join(' + ');

  const about = `${t('web.groups.people', { count: members.length })}${
    spent ? ` · ${t('web.group.spent', { amount: spent })}` : ''
  }`;
  const settlesIn = t('fx.group.settlesIn', { code: group.defaultCurrency });

  // Android (B1 shot group-active): people and what was spent, the "Si salda in" chip, the
  // Marsupio card, then the expenses with search. iPhone (E1): the card first, the rest under it
  const listHeader = (
    <View style={styles.header}>
      <UpdatedLine label={updated} />
      {isAndroid ? (
        <>
          <View style={styles.meta}>
            <View style={styles.avatars}>
              {members.slice(0, 4).map((member, index) => (
                <View key={member.id} style={0 < index ? styles.overlap : null}>
                  <Avatar name={member.name} email={member.email} image={member.image} size={30} />
                </View>
              ))}
            </View>
            <Text
              variant="footnote"
              color="secondaryLabel"
              style={styles.metaText}
              numberOfLines={2}
            >
              {about}
            </Text>
          </View>
          <View style={styles.chip}>
            <Icon name={icons.lock} size={14} color={colors.label} />
            <Text variant="caption1" weight="semibold">
              {settlesIn}
            </Text>
          </View>
        </>
      ) : null}
      {hasNoMembers ? <NoMembers group={group} /> : null}
      {exit.isArchived ? (
        <ArchivedNotice onUnarchive={exit.unarchive} loading={exit.unarchiving} />
      ) : null}
      <PouchCard
        view={pouch}
        members={members}
        fromBefore={fromBeforeBox}
        onSettle={
          // Nothing to settle: archived, everyone square, or no balances at all yet
          exit.isArchived ||
          pouch.square ||
          (!pouch.yours.length && pouch.others.every((row) => !row.balances.length))
            ? undefined
            : () => router.push({ pathname: '/settle-up', params })
        }
      />
      {isAndroid ? null : (
        <Text variant="footnote" color="secondaryLabel" style={styles.about}>
          {`${about} · ${settlesIn}`}
        </Text>
      )}
      {waitingSection}
      {expenses.length ? (
        <View style={styles.search}>
          {isAndroid ? (
            <ListTitle>{t('web.group.list_title')}</ListTitle>
          ) : (
            <View style={styles.iosSearchTitle}>
              <SectionHeader title={t('web.group.list_title')} />
            </View>
          )}
          <ExpenseSearchBar
            key={expenseSearch.resetKey}
            onChange={expenseSearch.setFilter}
            options={expenseSearch.options}
          />
        </View>
      ) : null}
    </View>
  );

  const empty = (() => {
    if (hasNoMembers) {
      return null;
    }

    if (expenseSearch.isFiltering && expenses.length) {
      return <NoMatchingExpenses onClear={expenseSearch.clear} />;
    }

    if (expensesNotOnPhone) {
      return <NotOnPhone />;
    }

    if (expensesQuery.isLoading) {
      return (
        <View style={styles.loading}>
          <Spinner />
        </View>
      );
    }

    if (isLoadError(expensesQuery, { offline })) {
      return (
        <EmptyState
          icon={icons.error}
          title={t('groups.group_load_error')}
          description={expensesQuery.error?.message}
          actionLabel={t('common.retry')}
          onAction={() => void expensesQuery.refetch()}
        />
      );
    }

    // "No expenses yet" would deny the ones above
    if (waiting.length) {
      return null;
    }

    return (
      <EmptyState
        icon={icons.receipt}
        title={t('groups.no_expenses')}
        description={exit.isArchived ? undefined : t('groups.no_expenses_description')}
        actionLabel={exit.isArchived ? undefined : t('groups.add_expense')}
        onAction={exit.isArchived ? undefined : () => router.push({ pathname: '/add', params })}
      />
    );
  })();

  return (
    <>
      {header}
      <SectionList
        onScroll={fab.onScroll}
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
            <ExpenseSwipe
              expense={item}
              userId={user.id}
              enabled={!exit.isArchived && !noConnection}
            >
              <ExpenseListItem
                expense={item}
                currentUserId={user.id}
                paidBy={item.paidByUser}
                payers={item.expenseParticipants}
                receiver={
                  'SETTLEMENT' === item.splitType
                    ? item.expenseParticipants.find(
                        (participant) => participant.userId !== item.paidBy,
                      )?.user
                    : undefined
                }
                net={getNetForUser(item, user.id)}
              />
            </ExpenseSwipe>
          </SectionCell>
        )}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={empty ?? undefined}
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
      {isAndroid &&
      !exit.isArchived &&
      !hasNoMembers &&
      (expenses.length ||
        waiting.length ||
        expensesNotOnPhone ||
        isLoadError(expensesQuery, { offline })) ? (
        <Fab
          icon={icons.add}
          label={t('balances.add_expense')}
          onPress={() => router.push({ pathname: '/add', params })}
          extended={fab.extended}
        />
      ) : null}
      <GroupStatsSheet
        groupId={groupId}
        firstExpenseAt={expenses[expenses.length - 1]?.createdAt}
        visible={statsOpen}
        onClose={() => setStatsOpen(false)}
      />
      {waitingSheet}
    </>
  );
};

const ListTitle: React.FC<{ children: string; style?: ViewStyle }> = ({ children, style }) => (
  <Text
    variant="footnote"
    weight="semibold"
    color="secondaryLabel"
    accessibilityRole="header"
    style={[styles.listTitle, style]}
  >
    {children.toUpperCase()}
  </Text>
);

const styles = StyleSheet.create({
  list: {
    flex: 1,
    backgroundColor: colors.groupedBackground,
  },
  content: {
    flexGrow: 1,
    paddingBottom: spacing[12],
  },
  // The header's gap is enough
  waiting: {
    marginBottom: 0,
  },
  waitingTitle: {
    paddingHorizontal: spacing[4],
  },
  search: {
    paddingHorizontal: spacing[4],
  },
  // The title brings its own margins
  iosSearchTitle: { marginHorizontal: -spacing[4] },
  listTitle: { marginBottom: spacing[2], letterSpacing: 0.5 },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingHorizontal: spacing[4],
  },
  metaText: { flex: 1 },
  about: { paddingHorizontal: spacing[8], marginTop: -spacing[3] },
  avatars: { flexDirection: 'row' },
  overlap: { marginLeft: -8 },
  chip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1],
    marginHorizontal: spacing[4],
    marginTop: -spacing[3],
    paddingHorizontal: spacing[2],
    paddingVertical: spacing[1],
    borderWidth: 1,
    borderColor: colors.secondaryLabel,
    borderRadius: androidRadii.chip,
  },
  header: {
    gap: spacing[5],
    paddingTop: spacing[2],
    paddingBottom: spacing[2],
  },
  loading: {
    paddingVertical: spacing[8],
    alignItems: 'center',
  },
});

export default GroupDetail;
