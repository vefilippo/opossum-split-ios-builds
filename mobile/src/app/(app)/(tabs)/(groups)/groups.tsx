import { router } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { AddExpenseAction } from '@/components/expense';
import { GroupCard } from '@/components/group/GroupCard';
import { groupsView } from '@/components/group/groupsView';
import {
  NotOnPhone,
  UpdatedLine,
  isEmptyForSure,
  isLoadError,
  oldestUpdate,
} from '@/components/offline';
import {
  EmptyState,
  FullScreenSpinner,
  Section,
  SectionHeader,
  Text,
  icons,
  useFabScroll,
} from '@/components/ui';
import { api } from '@/lib/api';
import { useNotOnPhone } from '@/lib/offline/useNotOnPhone';
import { useHasNoConnection, useIsOffline, useUpdatedLabel } from '@/lib/offline/useUpdatedAt';
import { colors, layout, spacing } from '@/theme/tokens';

const openCreateGroup = () => router.push('/groups/new');

/**
 * Every group you're in, as the website's src/pages/groups.tsx: "With open balances", "Settled",
 * then archived groups; each card with its people, last expense and your balance.
 */
const Groups = () => {
  const { t } = useTranslation();
  const fab = useFabScroll();
  const groupsQuery = api.group.getAllGroupsWithBalances.useQuery();
  const archivedQuery = api.group.getAllGroupsWithBalances.useQuery({ archived: true });
  const [refreshing, setRefreshing] = useState(false);
  const offline = useIsOffline();
  const noConnection = useHasNoConnection();
  const notOnPhone = useNotOnPhone(groupsQuery);
  const updated = useUpdatedLabel(
    oldestUpdate(groupsQuery, archivedQuery),
    groupsQuery.isError || archivedQuery.isError,
  );
  const archivedNotOnPhone = useNotOnPhone(archivedQuery);
  // Without an answer, "no archived groups" would be a guess
  const archivedMissing =
    undefined !== archivedQuery.data
      ? null
      : archivedNotOnPhone
        ? t('offline.needs_connection')
        : archivedQuery.isError
          ? t('groups.load_error')
          : null;

  const onRefresh = useCallback(() => {
    // It would wait for the connection
    if (noConnection) {
      return;
    }
    setRefreshing(true);
    void Promise.all([groupsQuery.refetch(), archivedQuery.refetch()]).finally(() =>
      setRefreshing(false),
    );
  }, [groupsQuery, archivedQuery, noConnection]);

  const view = groupsView(groupsQuery.data ?? [], archivedQuery.data ?? []);
  const hasAny = 0 < view.open.length + view.settled.length + view.archived.length;
  // The archived ones don't make up for a failed list of the current ones
  const failed =
    0 === view.open.length + view.settled.length && isLoadError(groupsQuery, { offline });
  const isEmpty = isEmptyForSure(groupsQuery, { offline, count: hasAny ? 1 : 0 });

  const cards = (list: typeof view.open, archived: boolean) =>
    list.map((group) => (
      <GroupCard
        key={group.id}
        group={group}
        lastDate={view.lastDate(group)}
        balances={view.openBalances(group)}
        archived={archived}
      />
    ));
  const section = (title: string, list: typeof view.open, archived = false) =>
    !list.length ? null : 'ios' === Platform.OS ? (
      <Section header={title}>{cards(list, archived)}</Section>
    ) : (
      <View style={styles.section}>
        <SectionHeader title={title} />
        {cards(list, archived)}
      </View>
    );

  const archived = (
    <>
      {section(t('groups.archived_groups'), view.archived, true)}
      {archivedMissing ? (
        <View style={styles.section}>
          <SectionHeader title={t('groups.archived_groups')} />
          <Text variant="subheadline" color="secondaryLabel" style={styles.missing}>
            {archivedMissing}
          </Text>
        </View>
      ) : null}
    </>
  );

  const current = (() => {
    if (notOnPhone) {
      return <NotOnPhone />;
    }
    if (groupsQuery.isLoading) {
      return <FullScreenSpinner />;
    }
    if (failed) {
      return (
        <EmptyState
          icon={icons.error}
          title={t('groups.load_error')}
          description={groupsQuery.error?.message}
          actionLabel={t('common.retry')}
          onAction={() => void groupsQuery.refetch()}
        />
      );
    }
    if (isEmpty) {
      return (
        <View style={styles.empty}>
          <EmptyState
            icon={icons.groups}
            title={t('web.groups.empty_title')}
            description={t('web.groups.empty_body')}
            actionLabel={t('web.groups.new')}
            onAction={openCreateGroup}
          />
          <Text variant="footnote" color="secondaryLabel" align="center" style={styles.join}>
            {t('web.groups.empty_join')}
          </Text>
        </View>
      );
    }
    return (
      <>
        {section(t('web.groups.section_open'), view.open)}
        {section(t('web.groups.section_settled'), view.settled)}
      </>
    );
  })();

  return (
    // No wrapping view: the list must be the screen's first view for the large title to collapse.
    <>
      <ScrollView
        onScroll={fab.onScroll}
        // Scrolls under the transparent header and collapses the large title.
        contentInsetAdjustmentBehavior="automatic"
        style={styles.screen}
        contentContainerStyle={[styles.list, hasAny && !failed ? null : styles.fill]}
        refreshControl={
          <RefreshControl
            enabled={!noConnection}
            refreshing={refreshing && !noConnection}
            onRefresh={onRefresh}
          />
        }
      >
        <UpdatedLine label={updated} />
        {current}
        {/* Under the error and the empty state too, but not under the spinner */}
        {groupsQuery.isLoading && !notOnPhone ? null : archived}
      </ScrollView>
      {/* No floating button over the empty state: its own button leads (call 1) */}
      {isEmpty ? null : (
        <AddExpenseAction
          extended={fab.extended}
          actions={[
            {
              label: t('web.groups.new'),
              icon: icons.groupAdd,
              onPress: openCreateGroup,
            },
          ]}
        />
      )}
    </>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  list: {
    paddingBottom: spacing[12],
  },
  fill: {
    flexGrow: 1,
  },
  section: {
    paddingTop: spacing[2],
  },
  missing: {
    paddingHorizontal: layout.sectionMargin + layout.rowPadding,
  },
  empty: {
    flexGrow: 1,
  },
  join: {
    paddingHorizontal: spacing[8],
    paddingBottom: spacing[12],
  },
});

export default Groups;
