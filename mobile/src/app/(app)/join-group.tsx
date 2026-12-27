import { getNetworkStateAsync } from 'expo-network';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Icon, Screen, Spinner, Text, icons, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { hasNoConnection } from '@/lib/offline/network';
import { colors, spacing } from '@/theme/tokens';

/**
 * Opens an invite link, `/join-group?groupId=<publicId>` like the web's src/pages/join-group.tsx:
 * joins the group (or skips that if you're already in it) and opens it.
 */
const JoinGroup = () => {
  const { t } = useTranslation();
  const { groupId: publicId } = useLocalSearchParams<{ groupId?: string }>();
  const utils = api.useUtils();
  const joinGroupMutation = api.group.joinByLink.useMutation();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) {
      return;
    }
    started.current = true;

    const openGroup = (groupId: number) =>
      router.replace({ pathname: '/groups/[groupId]', params: { groupId: String(groupId) } });
    // Back to the tabs under this screen, rather than a second copy of them
    const openGroups = () => router.dismissTo('/groups');

    const join = async () => {
      if (!publicId) {
        openGroups();
        return;
      }

      try {
        // Read from the phone now: opened from a link, the app may not know yet
        const offline = hasNoConnection(await getNetworkStateAsync().catch(() => ({})));
        // Not `fetch`: without a connection that waits, and joins by itself much later
        const memberships = offline
          ? (utils.group.getAllGroups.getData() ?? [])
          : await utils.client.group.getAllGroups.query();
        const existing = memberships.find((membership) => publicId === membership.group.publicId);

        if (existing) {
          openGroup(existing.groupId);
          return;
        }
        if (offline) {
          toast.error(t('offline.needs_connection_join'));
          openGroups();
          return;
        }

        const { groupId } = await joinGroupMutation.mutateAsync({ publicId });
        // The name comes with the refreshed list of your groups
        void utils.group.getAllGroups.invalidate();
        const joined = (await utils.client.group.getAllGroups.query().catch(() => [])).find(
          (membership) => groupId === membership.groupId,
        );
        if (joined) {
          toast.success(t('groups.joined', { name: joined.group.name }));
        }
        void utils.group.getAllGroupsWithBalances.invalidate();
        openGroup(groupId);
      } catch (error) {
        console.warn(error);
        toast.error(t('groups.join_failed'));
        openGroups();
      }
    };

    void join();
  }, [joinGroupMutation, publicId, t, utils]);

  return (
    // Shown for a moment while the invite is accepted, like ContentUnavailableView with progress.
    <Screen edges={['top', 'bottom']} background="grouped">
      <View style={styles.container} accessibilityLiveRegion="polite">
        <Icon name={icons.groups} size={56} color={colors.secondaryLabel} />
        <Text variant="title2" align="center" accessibilityRole="header">
          {t('groups.joining')}
        </Text>
        <Spinner size="large" />
      </View>
    </Screen>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[4],
    paddingHorizontal: spacing[8],
  },
});

export default JoinGroup;
