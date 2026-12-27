import * as SecureStore from 'expo-secure-store';
import { router } from 'expo-router';
import * as QuickActions from 'expo-quick-actions';
import { useQuickActionCallback } from 'expo-quick-actions/hooks';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform } from 'react-native';
import { create } from 'zustand';

import { api } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';

import {
  type ShortcutGroup,
  makeShortcutOpener,
  parseStoredGroup,
  serializeGroup,
  shortcutItems,
  validateShortcutGroup,
} from './shortcuts';

const STORAGE_KEY = 'shortcut_group';

const currentUserId = () => useAuthStore.getState().user?.id ?? null;

const readGroup = (): ShortcutGroup | null => {
  try {
    return parseStoredGroup(SecureStore.getItem(STORAGE_KEY), currentUserId());
  } catch {
    return null;
  }
};

/** The group the "Add to <group>" shortcut opens: the last one you saved an expense in. */
const useShortcutGroup = create<{ group: ShortcutGroup | null }>(() => ({ group: null }));

/** Called after an expense is saved, so the shortcut follows the group you used last. */
export const rememberShortcutGroup = (group: ShortcutGroup | null) => {
  const userId = currentUserId();
  if (!group || null === userId) {
    return;
  }
  useShortcutGroup.setState({ group });
  SecureStore.setItemAsync(STORAGE_KEY, serializeGroup(group, userId)).catch(console.warn);
};

/** Signing out: forget the group and take the shortcuts off the app icon. */
export const clearShortcuts = async () => {
  useShortcutGroup.setState({ group: null });
  await Promise.all([
    SecureStore.deleteItemAsync(STORAGE_KEY),
    'android' === Platform.OS ? QuickActions.setItems([]) : Promise.resolve(),
  ]).catch(console.warn);
};

/** Sets the app icon's shortcuts (Android) and opens the screen one of them asks for. */
export const useShortcuts = () => {
  const { t, i18n } = useTranslation();
  const group = useShortcutGroup((state) => state.group);
  const userId = useAuthStore((state) => state.user?.id ?? null);

  // The remembered group of the account now signed in, if any
  useEffect(() => {
    useShortcutGroup.setState({ group: readGroup() });
  }, [userId]);

  // Only while you're still in that group (not archived, not left), under its current name
  const groupsQuery = api.group.getAllGroups.useQuery(undefined, { enabled: null !== userId });
  const liveGroup = groupsQuery.data ? validateShortcutGroup(group, groupsQuery.data) : null;

  useEffect(() => {
    if ('android' !== Platform.OS) {
      return;
    }
    QuickActions.setItems(
      shortcutItems(liveGroup, {
        add: t('droid.shortcut_add'),
        addTo: t('droid.shortcut_add_to', { name: '{{name}}' }),
        settle: t('droid.shortcut_settle'),
      }),
    ).catch(console.warn);
    // By value: the groups query returns new objects on every fetch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveGroup?.id, liveGroup?.name, t, i18n.language]);

  // Opens each shortcut once: the hook calls back on every render with the launch action
  const [open] = useState(() => makeShortcutOpener((href) => router.push(href as never)));
  useQuickActionCallback(open);
};
