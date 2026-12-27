import { type NativeStackNavigationOptions, Stack } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Platform } from 'react-native';

import { useOpenPendingLink } from '@/providers/usePendingLink';
import { usePushNotifications } from '@/providers/usePushNotifications';
import { useWidgetSync } from '@/providers/useWidgetSync';
import { groupedScreenOptions, opaqueHeaderOptions, stackScreenOptions } from '@/theme/navigation';
import { useShortcuts } from '@/lib/useShortcuts';
import { withSheetRoute } from '@/theme/sheetRoute';

// Settle up and New group on Android: the page behind shows through the app's bottom sheet
const sheetOnAndroid = (options: NativeStackNavigationOptions) =>
  'android' === Platform.OS ? withSheetRoute(options) : options;

// A screen opened from a link at launch still has the tabs to go back to.
export const unstable_settings = {
  anchor: '(tabs)',
};

/** Signed-in screens: the tabs plus every detail screen and modal pushed on top of them. */
const AppLayout = () => {
  // The app icon's long-press shortcuts (call 25)
  useShortcuts();
  const { t } = useTranslation();
  usePushNotifications();
  useWidgetSync();
  useOpenPendingLink();

  return (
    <Stack screenOptions={stackScreenOptions}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen
        name="balances/[friendId]"
        options={{ title: t('screens.friend_balance'), ...groupedScreenOptions }}
      />
      <Stack.Screen
        name="groups/[groupId]"
        options={{ title: t('screens.group'), ...groupedScreenOptions }}
      />
      <Stack.Screen
        name="groups/new"
        options={sheetOnAndroid({
          presentation: 'modal',
          title: t('groups.create_title'),
          ...groupedScreenOptions,
        })}
      />
      <Stack.Screen
        name="groups/[groupId]/info"
        options={{
          // Android: "Dettagli del gruppo", as in the group menu (B1 call 16)
          title: 'android' === Platform.OS ? t('web.group.menu_info') : t('groups.info'),
          ...groupedScreenOptions,
        }}
      />
      <Stack.Screen
        name="groups/[groupId]/add-members"
        options={{ presentation: 'modal', title: t('groups.add_members'), ...groupedScreenOptions }}
      />
      <Stack.Screen
        name="groups/[groupId]/default-split"
        options={{
          presentation: 'modal',
          title: t('groups.default_split'),
          ...groupedScreenOptions,
        }}
      />
      <Stack.Screen name="join-group" options={{ headerShown: false }} />
      <Stack.Screen
        name="expenses/[expenseId]"
        options={{ title: t('screens.expense'), ...groupedScreenOptions }}
      />
      {/* Expenses and payments still on this phone (phase C) */}
      <Stack.Screen
        name="waiting"
        options={{ title: t('offline.title'), ...groupedScreenOptions }}
      />
      <Stack.Screen
        name="add"
        options={{
          presentation: 'fullScreenModal',
          title: t('screens.add_expense'),
          ...groupedScreenOptions,
        }}
      />
      <Stack.Screen name="new" options={{ headerShown: false }} />
      {/*
        The account tab's forms. Opaque headers, as a transparent header in a sheet covers the top of
        the content on iOS. Here rather than in the tab's stack, so they cover the tab bar on Android.
      */}
      <Stack.Screen
        name="edit-profile"
        options={{
          ...groupedScreenOptions,
          ...opaqueHeaderOptions,
          presentation: 'modal',
          title: t('account.edit_details'),
        }}
      />
      {/* Your feedback conversations (2026-12-17): pushed screens; the form stays a modal */}
      <Stack.Screen
        name="feedback/index"
        options={{ ...groupedScreenOptions, ...opaqueHeaderOptions, title: t('droid.fb_title') }}
      />
      <Stack.Screen
        name="feedback/[id]"
        options={{ ...opaqueHeaderOptions, title: t('droid.fb_title') }}
      />
      <Stack.Screen
        name="feedback/new"
        options={{
          ...groupedScreenOptions,
          ...opaqueHeaderOptions,
          presentation: 'modal',
          title: t('account.feedback'),
        }}
      />
      {/* Android's Notifications screen (B3a): pushed, covering the tab bar (B1 call 5) */}
      <Stack.Screen
        name="notifications"
        options={{ ...groupedScreenOptions, ...opaqueHeaderOptions, title: t('droid.notif_title') }}
      />
      <Stack.Screen
        name="delete-account"
        options={{
          ...groupedScreenOptions,
          ...opaqueHeaderOptions,
          presentation: 'modal',
          title: t('account.delete_account'),
        }}
      />
      <Stack.Screen
        name="settle-up"
        // A bottom sheet on both (B1 call 13). Android's has no header: each step puts its title in
        // the sheet and Save at its bottom (SettleFooter). A native form sheet there can't size
        // itself to steps that load their data, so the app's Material sheet hosts it.
        options={sheetOnAndroid({
          presentation: 'formSheet',
          sheetAllowedDetents: [0.6, 1],
          sheetGrabberVisible: true,
          title: t('screens.settle_up'),
          ...groupedScreenOptions,
        })}
      />
    </Stack>
  );
};

export default AppLayout;
