import { router } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, RefreshControl, StyleSheet, View } from 'react-native';

import { getPersonName, useCurrentUser } from '@/components/expense';
import { DefaultSplitSection } from '@/components/group/DefaultSplitSummary';
import { GroupRecurringRules } from '@/components/group/GroupRecurringRules';
import { useGroupDetails, useGroupIdParam } from '@/components/group/useGroupDetails';
import { useGroupExit } from '@/components/group/useGroupExit';
import { shareCsv } from '@/components/friend/exportCsv';
import { buildGroupExpensesCsv, groupCsvFileName } from '@/components/group/groupCsv';
import { shareInviteLink } from '@/components/group/invite';
import { NotOnPhone } from '@/components/offline';
import {
  Avatar,
  CurrencySheet,
  EmptyState,
  FullScreenSpinner,
  Icon,
  ListRow,
  Screen,
  Section,
  Spinner,
  Text,
  icons,
  rowInset,
  toast,
} from '@/components/ui';
import {
  settleInError,
  settleInFooter,
  settleInRow,
  settleInState,
} from '@/components/group/settleIn';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/dates';
import { getCurrency } from '@/lib/money';
import { useNeedsConnection } from '@/lib/offline/useNeedsConnection';
import { useNotOnPhone } from '@/lib/offline/useNotOnPhone';
import { colors, spacing } from '@/theme/tokens';

const MEMBER_AVATAR = 32;

/** Members, default split, recurring expenses and archive/leave, like the web's "Group info". */
const GroupInfo = () => {
  const { t } = useTranslation();
  const groupId = useGroupIdParam();
  const user = useCurrentUser();
  const utils = api.useUtils();
  const { query, group, notFound } = useGroupDetails(groupId);
  const exit = useGroupExit(group, user?.id);
  const [refreshing, setRefreshing] = useState(false);
  const expensesQuery = api.group.getExpenses.useQuery(
    { groupId },
    { enabled: 'android' === Platform.OS && Number.isInteger(groupId) },
  );

  // B1 call 15: the group's expenses as a CSV through the share sheet
  const exportExpenses = () => {
    if (!group || !user) {
      return;
    }
    const csv = buildGroupExpensesCsv({
      expenses: expensesQuery.data ?? [],
      youId: user.id,
      groupCurrency: group.defaultCurrency,
      categoryOf: (key) =>
        String(t(`expense.categories.${key}` as never, { defaultValue: key } as never)),
    });
    shareCsv(csv, groupCsvFileName(group.name), t('droid.export_expenses')).catch(() =>
      toast.error(t('common.something_went_wrong')),
    );
  };
  const { disabled: offline, reason } = useNeedsConnection();
  const notOnPhone = useNotOnPhone(query);
  const [currencyOpen, setCurrencyOpen] = useState(false);
  const updateCurrency = api.group.updateCurrency.useMutation();

  // Anyone can change it, while everyone is settled up (0.8 decision 4)
  const changeCurrency = async (currency: string) => {
    try {
      await updateCurrency.mutateAsync({ groupId, currency });
      await Promise.all([
        utils.group.getGroupDetails.invalidate({ groupId }),
        utils.group.getAllGroupsWithBalances.invalidate(),
      ]);
    } catch (error) {
      const key = error instanceof Error ? settleInError(error.message) : null;
      toast.error(key ? t(key) : t('common.something_went_wrong'));
    }
  };

  const onRefresh = useCallback(() => {
    if (offline) {
      return;
    }
    setRefreshing(true);
    void Promise.all([
      query.refetch(),
      utils.recurring.getGroupRules.invalidate({ groupId }),
    ]).finally(() => setRefreshing(false));
  }, [groupId, offline, query, utils]);

  if (notOnPhone) {
    return (
      <Screen edges={[]} background="grouped" padded={false}>
        <NotOnPhone />
      </Screen>
    );
  }

  if (notFound || (!group && query.isError)) {
    return (
      <Screen edges={[]} background="grouped">
        <EmptyState
          icon={notFound ? icons.groups : icons.error}
          title={notFound ? t('groups.not_found') : t('groups.group_load_error')}
          description={notFound ? t('groups.not_found_description') : query.error?.message}
          actionLabel={notFound ? undefined : t('common.retry')}
          onAction={notFound ? undefined : () => void query.refetch()}
        />
      </Screen>
    );
  }

  if (!group || !user) {
    return (
      <>
        <FullScreenSpinner grouped />
      </>
    );
  }

  const currencyName = getCurrency(group.defaultCurrency)?.name;
  const currencyLocked = 'locked' === settleInState(group.groupBalances);
  const settleRow = settleInRow(settleInState(group.groupBalances), exit.isArchived);

  return (
    <Screen
      edges={[]}
      background="grouped"
      scroll
      padded={false}
      refreshControl={
        <RefreshControl
          enabled={!offline}
          refreshing={refreshing && !offline}
          onRefresh={onRefresh}
        />
      }
    >
      {'android' === Platform.OS ? (
        <>
          {/* B1 call 16 (shot group-details): "Si salda in" first, then members, the default
              split and when it was created, then the group's actions */}
          <Section
            header={t('fx.group.det.cur.label')}
            footer={settleRow.footer ? t(settleRow.footer) : undefined}
          >
            <ListRow
              left={
                settleRow.locked ? (
                  <Icon name={icons.lock} size={22} color={colors.label} />
                ) : undefined
              }
              title={
                currencyName ? `${currencyName} (${group.defaultCurrency})` : group.defaultCurrency
              }
              subtitle={settleRow.pressable && reason ? reason : t('fx.group.det.cur.hint')}
              disabled={offline && settleRow.pressable}
              right={updateCurrency.isLoading ? <Spinner /> : undefined}
              accessory={settleRow.pressable && !updateCurrency.isLoading ? 'chevron' : undefined}
              // Locked reads as plain information, not as a greyed-out control
              onPress={
                settleRow.pressable && !updateCurrency.isLoading
                  ? () => setCurrencyOpen(true)
                  : undefined
              }
              accessibilityLabel={[
                `${t('fx.group.det.cur.label')}: ${group.defaultCurrency}`,
                settleRow.pressable ? reason : undefined,
              ]
                .filter(Boolean)
                .join('. ')}
            />
          </Section>
          <Section
            header={`${t('fx.group.det.members')} · ${group.groupUsers.length}`}
            separatorInset={rowInset(MEMBER_AVATAR)}
          >
            {group.groupUsers.map(({ user: member }) => (
              <ListRow
                key={member.id}
                left={
                  <Avatar
                    name={member.name}
                    email={member.email}
                    image={member.image}
                    size={MEMBER_AVATAR}
                  />
                }
                title={getPersonName(member)}
              />
            ))}
          </Section>
          {/* An archived group is read-only */}
          {exit.isArchived ? null : <DefaultSplitSection group={group} />}

          <Section>
            <ListRow title={t('fx.group.det.created')} detail={formatDate(group.createdAt)} />
          </Section>
          <GroupRecurringRules groupId={groupId} />

          <Section header={t('droid.group_actions')}>
            {exit.isArchived ? null : (
              <>
                <ListRow
                  left={<Icon name={icons.groupAdd} color={colors.label} />}
                  title={t('web.group.menu_members')}
                  subtitle={reason}
                  disabled={offline}
                  onPress={() =>
                    router.push({
                      pathname: '/groups/[groupId]/add-members',
                      params: { groupId: String(groupId) },
                    })
                  }
                />
                <ListRow
                  left={<Icon name={icons.share} color={colors.label} />}
                  title={t('droid.share_invite')}
                  subtitle={reason}
                  disabled={offline}
                  onPress={() => void shareInviteLink(group, t)}
                />
              </>
            )}
            <ListRow
              left={<Icon name={icons.export} color={colors.label} />}
              title={t('droid.export_expenses')}
              subtitle={reason}
              disabled={offline}
              onPress={exportExpenses}
            />
            {exit.actions.map((action, index) => (
              <ListRow
                key={action.label}
                left={
                  <Icon
                    name={action.icon}
                    color={action.destructive ? colors.negative : colors.label}
                  />
                }
                title={action.label}
                destructive={action.destructive}
                subtitle={reason}
                disabled={offline || exit.loading}
                right={exit.loading && 0 === index ? <Spinner /> : undefined}
                onPress={action.onPress}
              />
            ))}
          </Section>
        </>
      ) : (
        <>
          <View style={styles.title}>
            <Avatar group name={group.name} size={72} />
            <Text variant="title2" align="center" numberOfLines={2} accessibilityRole="header">
              {group.name}
            </Text>
          </View>

          <Section header={t('groups.members')} separatorInset={rowInset(MEMBER_AVATAR)}>
            {group.groupUsers.map(({ user: member }) => (
              <ListRow
                key={member.id}
                left={
                  <Avatar
                    name={member.name}
                    email={member.email}
                    image={member.image}
                    size={MEMBER_AVATAR}
                  />
                }
                title={getPersonName(member)}
              />
            ))}
            {exit.isArchived ? null : (
              <ListRow
                left={
                  <View style={styles.iconSlot}>
                    <Icon name={icons.groupAdd} color={colors.tint} />
                  </View>
                }
                title={t('groups.add_members')}
                subtitle={reason}
                disabled={offline}
                action
                onPress={() =>
                  router.push({
                    pathname: '/groups/[groupId]/add-members',
                    params: { groupId: String(groupId) },
                  })
                }
              />
            )}
          </Section>

          {/* An archived group is read-only */}
          {exit.isArchived ? null : <DefaultSplitSection group={group} />}

          <GroupRecurringRules groupId={groupId} />

          <Section
            header={t('groups.details')}
            footer={(() => {
              const footer = settleInFooter(
                currencyLocked ? 'locked' : 'changeable',
                exit.isArchived,
              );
              return footer ? t(footer) : undefined;
            })()}
          >
            <ListRow
              title={t('fx.group.det.cur.label')}
              subtitle={reason}
              detail={
                currencyName ? `${group.defaultCurrency} · ${currencyName}` : group.defaultCurrency
              }
              right={
                updateCurrency.isLoading ? (
                  <Spinner />
                ) : currencyLocked ? (
                  // The lock replaces the detail, so it says the currency too
                  <View style={styles.locked}>
                    <Text color="secondaryLabel">
                      {currencyName
                        ? `${group.defaultCurrency} · ${currencyName}`
                        : group.defaultCurrency}
                    </Text>
                    <Icon name={icons.lock} size={16} color={colors.secondaryLabel} />
                  </View>
                ) : undefined
              }
              accessory={
                currencyLocked || exit.isArchived || updateCurrency.isLoading
                  ? undefined
                  : 'chevron'
              }
              disabled={offline || currencyLocked || exit.isArchived || updateCurrency.isLoading}
              onPress={() => setCurrencyOpen(true)}
            />
            <ListRow title={t('groups.group_created')} detail={formatDate(group.createdAt)} />
          </Section>

          <Section>
            {exit.actions.map((action, index) => (
              <ListRow
                key={action.label}
                title={action.label}
                destructive={action.destructive}
                subtitle={reason}
                disabled={offline || exit.loading}
                right={exit.loading && 0 === index ? <Spinner /> : undefined}
                onPress={action.onPress}
              />
            ))}
          </Section>
        </>
      )}
      <CurrencySheet
        visible={currencyOpen}
        value={group.defaultCurrency}
        pinned={{ code: group.defaultCurrency, kind: 'group' }}
        confirm={{
          title: t('fx.group.pick.title'),
          subtitle: t('fx.group.pick.sub'),
          saveLabel: (code) => t('fx.group.pick.save', { code }),
        }}
        onChange={(currency) => void changeCurrency(currency)}
        onClose={() => setCurrencyOpen(false)}
      />
    </Screen>
  );
};

const styles = StyleSheet.create({
  locked: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  title: {
    alignItems: 'center',
    gap: spacing[2],
    paddingHorizontal: spacing[4],
    paddingTop: spacing[2],
    paddingBottom: spacing[6],
  },
  iconSlot: {
    width: MEMBER_AVATAR,
    alignItems: 'center',
  },
});

export default GroupInfo;
