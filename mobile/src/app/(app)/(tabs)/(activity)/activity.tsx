import { Stack, router, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, Platform, RefreshControl, SectionList, StyleSheet, View } from 'react-native';
import { type SearchBarCommands } from 'react-native-screens';

import { activityDays } from '~/utils/activityFeed';

import { type ActivityEntry, ActivityItem } from '@/components/activity/ActivityItem';
import { AddExpenseAction, EXPENSE_ICON_SIZE, useCurrentUser } from '@/components/expense';
import {
  NotOnPhone,
  UpdatedLine,
  isEmptyForSure,
  isLoadError,
  isPartialSearch,
} from '@/components/offline';
import {
  Button,
  EmptyState,
  FullScreenSpinner,
  InsetStickyHeader,
  SectionCell,
  SectionHeader,
  Separator,
  Text,
  icons,
  rowInset,
  useFabScroll,
} from '@/components/ui';
import { api } from '@/lib/api';
import { useNotOnPhone } from '@/lib/offline/useNotOnPhone';
import { useHasNoConnection, useIsOffline, useUpdatedLabel } from '@/lib/offline/useUpdatedAt';
import { colors, layout, spacing } from '@/theme/tokens';
import { activityEntries, shouldLoadMore } from '@/components/activity/activityPages';

const isIOS = 'ios' === Platform.OS;

type ActivitySection = { key: string; title: string; data: ActivityEntry[] };

const RowSeparator = () => <Separator inset={rowInset(EXPENSE_ICON_SIZE)} />;

const matches = (entry: ActivityEntry, query: string) => {
  const { expense } = entry;
  return [
    expense.name,
    expense.group?.name,
    expense.paidByUser.name,
    expense.paidByUser.email,
    expense.deletedByUser?.name,
  ].some((value) => value?.toLocaleLowerCase().includes(query));
};

/**
 * The web's src/pages/activity.tsx: every expense you're part of, grouped by the expense's own
 * date under sticky headers (an expense entered late says "added on …"), 25 at a time. Search
 * filters what's loaded and keeps loading more while it's open.
 */
const Activity = () => {
  const fab = useFabScroll();
  const { t, i18n } = useTranslation();
  const user = useCurrentUser();
  // The server's paged feed, like the website: 25 at a time, more at the end of the list
  const expensesQuery = api.user.getActivity.useInfiniteQuery(
    {},
    { getNextPageParam: (page) => page.nextCursor ?? undefined },
  );
  const offline = useIsOffline();
  const noConnection = useHasNoConnection();
  const notOnPhone = useNotOnPhone(expensesQuery);
  const updated = useUpdatedLabel(expensesQuery.dataUpdatedAt, expensesQuery.isError);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const searchBar = useRef<SearchBarCommands>(null);
  const query = search.trim().toLocaleLowerCase();

  const endSearch = useCallback(() => {
    setSearch('');
    setIsSearching(false);
  }, []);

  // Android: the back button closes the search first. The search bar's own back handling doesn't
  // run inside the native tabs, so back would switch to the first tab with the search still open.
  useFocusEffect(
    useCallback(() => {
      if (!isSearching || 'android' !== Platform.OS) {
        return;
      }

      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        searchBar.current?.cancelSearch();
        endSearch();
        return true;
      });
      return () => subscription.remove();
    }, [endSearch, isSearching]),
  );

  const onRefresh = useCallback(() => {
    // It would wait for the connection
    if (noConnection) {
      return;
    }
    setRefreshing(true);
    void expensesQuery.refetch().finally(() => setRefreshing(false));
  }, [expensesQuery, noConnection]);

  const sections = useMemo(() => {
    const dayTitle = (label: 'today' | 'yesterday' | Date) => {
      if ('today' === label || 'yesterday' === label) {
        return t(`web.activity.${label}`);
      }
      const options = { weekday: 'short', day: 'numeric', month: 'short' } as const;
      try {
        return new Intl.DateTimeFormat(i18n.language, options).format(label);
      } catch {
        return new Intl.DateTimeFormat('en', options).format(label);
      }
    };
    const entries = activityEntries(expensesQuery.data?.pages);
    const filtered = query ? entries.filter((entry) => matches(entry, query)) : entries;

    return activityDays(filtered, new Date()).map<ActivitySection>((day) => ({
      key: day.key,
      title: dayTitle(day.label),
      data: day.items,
    }));
  }, [expensesQuery.data, query, t, i18n.language]);

  const loadMore = useCallback(() => {
    if (
      // Only the first page is on the phone
      !noConnection &&
      shouldLoadMore({
        hasNextPage: !!expensesQuery.hasNextPage,
        isFetching: expensesQuery.isFetching,
        searching: !!query,
      })
    ) {
      void expensesQuery.fetchNextPage();
    }
  }, [expensesQuery, noConnection, query]);

  // Search covers only what's loaded: keep loading while searching. Not after a page failed: the
  // person sees the error and retries, instead of the app asking again without end
  useEffect(() => {
    if (query && !expensesQuery.isError) {
      loadMore();
    }
  }, [query, loadMore, expensesQuery.data, expensesQuery.isError]);

  const empty = (() => {
    if (notOnPhone) {
      return <NotOnPhone />;
    }

    if (expensesQuery.isLoading || !user) {
      return <FullScreenSpinner />;
    }

    // Also while searching: a page that failed may hold the match
    if (isLoadError(expensesQuery, { offline })) {
      return (
        <EmptyState
          icon={icons.error}
          title={t('web.activity.error_title')}
          description={expensesQuery.error?.message}
          actionLabel={t('common.retry')}
          onAction={() => void expensesQuery.refetch()}
        />
      );
    }

    if (query) {
      return (
        <EmptyState
          icon={icons.search}
          title={t('activity.no_results')}
          description={t('activity.no_results_description', { query: search.trim() })}
        />
      );
    }

    return (
      <EmptyState
        // Offline the banner on Balances has the only one
        mascot={!offline}
        title={t('web.activity.empty_title')}
        description={t('web.activity.empty_body')}
        actionLabel={t('web.activity.empty_add')}
        onAction={() => router.push('/add')}
      />
    );
  })();
  const isEmpty = !query && isEmptyForSure(expensesQuery, { offline, count: sections.length });

  return (
    // No wrapping view: the list must be the screen's first view for the large title to collapse.
    <>
      <SectionList
        onScroll={fab.onScroll}
        sections={user ? sections : []}
        keyExtractor={(entry) => entry.expenseId}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        // Scrolls under the transparent header and collapses the large title.
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="on-drag"
        style={styles.screen}
        // InsetStickyHeader pins below the navigation bar, which the search bar hides while it's
        // active; results scroll with their headers instead, like Mail's.
        // iPhone: each day is its own card, with its title above it (E1)
        stickySectionHeadersEnabled={!isIOS && !isSearching}
        StickyHeaderComponent={InsetStickyHeader}
        renderSectionHeader={({ section }) =>
          isIOS ? (
            <SectionHeader title={section.title} />
          ) : (
            // Android: the day on a tinted band, as the website's day headers (B1 call 17)
            <View style={[styles.sectionHeader, styles.band]}>
              <Text variant="headline" accessibilityRole="header">
                {section.title}
              </Text>
            </View>
          )
        }
        renderItem={({ item, index, section }) => {
          const row = user ? <ActivityItem entry={item} currentUserId={user.id} /> : null;
          return isIOS ? (
            <SectionCell
              first={0 === index}
              last={index === section.data.length - 1}
              separatorInset={rowInset(EXPENSE_ICON_SIZE)}
            >
              {row}
            </SectionCell>
          ) : (
            row
          );
        }}
        ItemSeparatorComponent={isIOS ? undefined : RowSeparator}
        ListHeaderComponent={
          isSearching ? undefined : (
            <>
              <UpdatedLine label={updated} />
              {sections.length && !isIOS ? (
                <Text variant="subheadline" color="secondaryLabel" style={styles.intro}>
                  {t('web.activity.intro')}
                </Text>
              ) : null}
            </>
          )
        }
        ListFooterComponent={
          isPartialSearch(expensesQuery, { query, count: sections.length }) ? (
            <View style={styles.partial}>
              <Text variant="subheadline" color="secondaryLabel" align="center">
                {t('offline.search_partial')}
              </Text>
              <Button
                title={t('common.retry')}
                variant="gray"
                loading={expensesQuery.isFetching}
                disabled={noConnection}
                onPress={() => void expensesQuery.refetch()}
              />
            </View>
          ) : undefined
        }
        ListEmptyComponent={empty}
        contentContainerStyle={sections.length ? styles.list : styles.emptyList}
        refreshControl={
          <RefreshControl
            enabled={!noConnection}
            refreshing={refreshing && !noConnection}
            onRefresh={onRefresh}
          />
        }
      />
      <Stack.SearchBar
        ref={searchBar}
        placeholder={t('activity.search_placeholder')}
        onChangeText={(event) => setSearch(event.nativeEvent.text)}
        onFocus={() => setIsSearching(true)}
        // iOS: Cancel; Android: the search view's ✕ on an empty query, or back.
        onCancelButtonPress={endSearch}
        onClose={endSearch}
      />
      {/* No floating button over the empty state: its own button leads (call 1) */}
      {isEmpty ? null : <AddExpenseAction extended={fab.extended} />}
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
  emptyList: {
    flexGrow: 1,
  },
  intro: {
    paddingHorizontal: layout.rowPadding,
    paddingTop: spacing[2],
  },
  partial: {
    alignItems: 'center',
    gap: spacing[2],
    paddingHorizontal: layout.rowPadding,
    paddingTop: spacing[6],
  },
  sectionHeader: {
    backgroundColor: colors.background,
    paddingHorizontal: layout.rowPadding,
    paddingTop: spacing[4],
    paddingBottom: spacing[2],
  },
  band: {
    backgroundColor: colors.fill,
    paddingTop: spacing[2],
    marginTop: spacing[3],
  },
});

export default Activity;
