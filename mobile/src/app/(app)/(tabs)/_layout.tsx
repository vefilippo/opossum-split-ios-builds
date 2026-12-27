import { NativeTabs } from 'expo-router/native-tabs';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Platform } from 'react-native';

import { tabBadge, waitingCounts } from '@/components/offline';
import { summaryText } from '@/components/offline/waitingText';
import { icons, tabIcon } from '@/components/ui';
import { api } from '@/lib/api';
import { useOutbox } from '@/lib/offline/useOutbox';
import { useChangelog, useWhatsNewState } from '@/lib/whatsNew';
import { tabBarOptions } from '@/theme/navigation';
import { colors } from '@/theme/tokens';
import { unseenEntries } from '~/lib/whatsNew';

/**
 * The system tab bar: UITabBar on iOS (Liquid Glass on iOS 26), Material navigation bar on
 * Android. Each tab is a group with its own native stack, for the large-title header. "Add expense"
 * isn't a tab: it's the "+" in each tab's navigation bar (a FAB on Android), see AddExpenseAction.
 */
const TabsLayout = () => {
  const { t } = useTranslation();
  const { data: entries = [] } = useChangelog();
  const whatsNew = useWhatsNewState();
  const hasNews = !!whatsNew && 0 < unseenEntries(entries, whatsNew).length;
  // Or a reply to your feedback not read yet (2026-12-17)
  const feedbackUnread = 0 < (api.user.feedbackUnread.useQuery().data?.count ?? 0);
  const items = useOutbox((state) => state.items);
  const badge = tabBadge(items);
  // Android has one badge colour for the whole bar. The usual pink would vanish on the selected
  // tab's pill, and is never used for something that went wrong.
  const badgeColors =
    badge && 'android' === Platform.OS
      ? {
          badgeBackgroundColor: '!' === badge ? colors.destructive : colors.label,
          badgeTextColor: colors.background,
        }
      : null;
  const waiting = summaryText(waitingCounts(items), t)?.title;

  return (
    <NativeTabs {...tabBarOptions} {...badgeColors}>
      <NativeTabs.Trigger
        name="(balances)"
        accessibilityLabel={waiting ? `${t('tabs.balances')}, ${waiting}` : undefined}
      >
        <NativeTabs.Trigger.Icon {...tabIcon(icons.balances, icons.balancesSelected)} />
        <NativeTabs.Trigger.Label>{t('tabs.balances')}</NativeTabs.Trigger.Label>
        {/* Expenses and payments still on this phone; "!" when one needs fixing (phase C) */}
        {badge ? <NativeTabs.Trigger.Badge>{badge}</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(groups)">
        <NativeTabs.Trigger.Icon {...tabIcon(icons.groups, icons.groupsSelected)} />
        <NativeTabs.Trigger.Label>{t('tabs.groups')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(activity)">
        <NativeTabs.Trigger.Icon {...tabIcon(icons.activity)} />
        <NativeTabs.Trigger.Label>{t('tabs.activity')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(account)">
        <NativeTabs.Trigger.Icon {...tabIcon(icons.account, icons.accountSelected)} />
        <NativeTabs.Trigger.Label>{t('tabs.account')}</NativeTabs.Trigger.Label>
        {/* What's new: a dot on the tab until the list is opened (answer E) */}
        {hasNews || feedbackUnread ? <NativeTabs.Trigger.Badge /> : null}
      </NativeTabs.Trigger>
    </NativeTabs>
  );
};

export default TabsLayout;
