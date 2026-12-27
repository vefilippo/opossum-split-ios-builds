import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Platform, RefreshControl, Share, StyleSheet } from 'react-native';

import { refreshWidgets } from '../../../../../modules/opossum-widget';
import { BalanceSummaryCard } from '@/components/balances/BalanceSummaryCard';
import { OfflineBanner } from '@/components/balances/OfflineBanner';
import { PersonBalanceRow } from '@/components/balances/PersonBalanceRow';
import { balancesView } from '@/components/balances/balancesView';
import { settleRouteFor, settleTargets } from '@/components/settle/settleTargets';
import { AddExpenseAction, useCurrentUser } from '@/components/expense';
import { filterPeople } from '@/components/friend/balanceSearch';
import {
  DamagedRow,
  NotOnPhone,
  UpdatedLine,
  WaitingSummaryRow,
  isEmptyForSure,
  isLoadError,
  waitingCounts,
} from '@/components/offline';
import {
  EmptyState,
  FullScreenSpinner,
  HeaderActions,
  SectionCell,
  SectionHeader,
  useFabScroll,
  Separator,
  icons,
  rowInset,
} from '@/components/ui';
import { WhatsNewSheet } from '@/components/whats-new/WhatsNewSheet';
import { api } from '@/lib/api';
import { API_URL } from '@/lib/config';
import { useNotOnPhone } from '@/lib/offline/useNotOnPhone';
import { useOutbox } from '@/lib/offline/useOutbox';
import { useHasNoConnection, useIsOffline, useUpdatedLabel } from '@/lib/offline/useUpdatedAt';
import { colors, layout, spacing } from '@/theme/tokens';

const isIOS = 'ios' === Platform.OS;

const PersonSeparator = () => <Separator inset={rowInset(layout.rowAvatar)} />;

const openWaiting = () => router.push('/waiting');

/**
 * The web's src/pages/balances.tsx: "In total, in EUR" with what you're owed and owe, other
 * currencies apart, then "Person by person". On iPhone the people are an inset list with a search
 * field in the bar (E1).
 */
const Balances = () => {
  const { t } = useTranslation();
  const balanceQuery = api.user.getBalances.useQuery();
  // The home-screen widgets show these numbers too: refresh them after every sync (B1 call 24)
  const balancesUpdatedAt = balanceQuery.dataUpdatedAt;
  useEffect(() => {
    if (balancesUpdatedAt) {
      refreshWidgets().catch(console.warn);
    }
  }, [balancesUpdatedAt]);
  const fab = useFabScroll();
  const user = useCurrentUser();
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const offline = useIsOffline();
  const noConnection = useHasNoConnection();
  const notOnPhone = useNotOnPhone(balanceQuery);
  const updated = useUpdatedLabel(balancesUpdatedAt, balanceQuery.isError);
  const waitingItems = useOutbox((state) => state.items);
  const damaged = useOutbox((state) => state.damaged);

  const onRefresh = useCallback(() => {
    // It would wait for the connection
    if (noConnection) {
      return;
    }
    setRefreshing(true);
    void balanceQuery.refetch().finally(() => setRefreshing(false));
  }, [balanceQuery, noConnection]);

  /** "Invite a friend": the website's share text and the site's address. */
  const inviteFriend = useCallback(() => {
    Share.share({ message: `${t('web.balances.share_text')} ${API_URL}` }).catch(console.warn);
  }, [t]);

  const data = balanceQuery.data;
  const view = data ? balancesView(data.rows, user?.currency ?? 'EUR') : null;
  const isEmpty = !!view && 0 === view.people.length;
  const searching = '' !== search.trim();
  const people = filterPeople(view?.people ?? [], search);

  // Opened by the "Salda" shortcut (B1 call 25): straight to the one person you owe, the who-step
  // for several, or just Balances. Once, then the flag is cleared.
  const { settle } = useLocalSearchParams<{ settle?: string }>();
  useEffect(() => {
    if (!settle || !view) {
      return;
    }
    router.setParams({ settle: undefined });
    const route = settleRouteFor(settleTargets(data!.rows, view.mainCurrency));
    if (route) {
      router.push(route as never);
    }
  }, [settle, view, data]);

  const empty = (() => {
    if (searching && !isEmpty) {
      return <EmptyState icon={icons.search} title={t('balances.no_results')} />;
    }

    if (notOnPhone) {
      return <NotOnPhone />;
    }

    if (balanceQuery.isLoading) {
      return <FullScreenSpinner />;
    }

    if (!data || isLoadError(balanceQuery, { offline })) {
      return (
        <EmptyState
          icon={icons.error}
          title={t('balances.load_error')}
          description={balanceQuery.error?.message}
          actionLabel={t('common.retry')}
          onAction={() => void balanceQuery.refetch()}
        />
      );
    }

    return (
      <EmptyState
        // Offline the banner's is the only one
        mascot={!offline}
        title={t('web.balances.empty_title')}
        description={t('web.balances.empty_body')}
        actionLabel={t('web.balances.empty_add')}
        onAction={() => router.push('/add')}
        secondaryLabel={t('web.balances.empty_group')}
        onSecondary={() => router.push('/groups/new')}
      />
    );
  })();

  // The list is always rendered, also while loading: the navigation bar tracks the scroll view
  // it finds when the screen appears, to collapse the large title.
  const body = (
    <FlatList
      onScroll={fab.onScroll}
      data={people}
      keyExtractor={(item) => String(item.friend.id)}
      // Scrolls under the transparent header and collapses the large title.
      contentInsetAdjustmentBehavior="automatic"
      style={styles.screen}
      keyboardDismissMode="on-drag"
      renderItem={({ item, index }) => {
        const row = <PersonBalanceRow friend={item.friend} balances={item.balances} />;
        return isIOS ? (
          <SectionCell
            first={0 === index}
            last={index === people.length - 1}
            separatorInset={rowInset(layout.rowAvatar)}
          >
            {row}
          </SectionCell>
        ) : (
          row
        );
      }}
      ItemSeparatorComponent={isIOS ? undefined : PersonSeparator}
      ListHeaderComponent={
        searching ? undefined : (
          <>
            {/* No connection: the playing-dead banner above everything (B3c) */}
            <OfflineBanner />
            {damaged ? <DamagedRow onPress={openWaiting} /> : null}
            <WaitingSummaryRow {...waitingCounts(waitingItems)} onPress={openWaiting} />
            <UpdatedLine label={updated} />
            {view && !isEmpty ? (
              <>
                <BalanceSummaryCard view={view} />
                <SectionHeader title={t('web.balances.people')} />
              </>
            ) : null}
          </>
        )
      }
      ListEmptyComponent={empty}
      contentContainerStyle={people.length ? styles.list : styles.emptyList}
      refreshControl={
        <RefreshControl
          enabled={!noConnection}
          refreshing={refreshing && !noConnection}
          onRefresh={onRefresh}
        />
      }
    />
  );

  return (
    // No wrapping view: the list must be the screen's first view for the large title to collapse.
    <>
      {body}
      {isIOS ? (
        <>
          <Stack.SearchBar
            placeholder={t('balances.search_friends')}
            onChangeText={(event) => setSearch(event.nativeEvent.text)}
            onCancelButtonPress={() => setSearch('')}
            hideWhenScrolling
          />
          <HeaderActions
            actions={[
              { label: t('web.balances.invite'), icon: icons.personAdd, onPress: inviteFriend },
              {
                label: t('balances.add_expense'),
                icon: icons.add,
                variant: 'prominent',
                onPress: () => router.push('/add'),
              },
            ]}
          />
        </>
      ) : (
        <>
          <HeaderActions
            actions={[
              { label: t('web.balances.invite'), icon: icons.personAdd, onPress: inviteFriend },
            ]}
          />
          {/* No floating button over the empty state: its own buttons lead (call 1) */}
          {!data ||
          isEmptyForSure(balanceQuery, { offline, count: view?.people.length ?? 0 }) ? null : (
            <AddExpenseAction extended={fab.extended} />
          )}
        </>
      )}
      <WhatsNewSheet />
    </>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  list: {
    paddingTop: spacing[2],
    paddingBottom: spacing[12],
  },
  emptyList: {
    flexGrow: 1,
  },
});

export default Balances;
