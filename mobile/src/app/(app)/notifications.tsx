import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, Linking, ScrollView, StyleSheet, Switch } from 'react-native';

import { notifScreenRows } from '@/components/account/notifRows';
import { Icon, ListRow, Section, Spinner, Text, icons, toast } from '@/components/ui';
import { confirmAction } from '@/lib/dialogs';
import { useNeedsConnection } from '@/lib/offline/useNeedsConnection';
import { enablePush, getMutedChannels, setChannelMuted } from '@/lib/push';
import { type PushChannel } from '@/lib/pushPrefs';
import { useAuthStore } from '@/store/authStore';
import { colors, spacing } from '@/theme/tokens';

/** Android's own settings for this app's notifications: sound, pop-up, lock screen. */
const openSystemSettings = () => {
  const pkg = Constants.expoConfig?.android?.package;
  const open = pkg
    ? Linking.sendIntent('android.settings.APP_NOTIFICATION_SETTINGS', [
        { key: 'android.provider.extra.APP_PACKAGE', value: pkg },
      ])
    : Linking.openSettings();
  open.catch(() => Linking.openSettings().catch(console.warn));
};

/**
 * Account → Notifications on Android (B1 call 22, B3 additions): one switch per kind, saved on this
 * phone and on the server, plus Android's own settings. Mockup: account.html?state=notif.
 */
const NotificationsScreen = () => {
  const { t } = useTranslation();
  const sessionToken = useAuthStore((state) => state.token);
  const [muted, setMuted] = useState<PushChannel[] | null>(null);
  const [permitted, setPermitted] = useState(true);
  const [busy, setBusy] = useState(false);
  const { disabled: offline, reason } = useNeedsConnection();

  const refresh = useCallback(() => {
    Promise.all([getMutedChannels(), Notifications.getPermissionsAsync()])
      .then(([saved, permission]) => {
        setMuted(saved);
        setPermitted(permission.granted);
      })
      .catch(console.warn);
  }, []);

  // The permission can change in Android's settings while the app is in the background
  useEffect(() => {
    refresh();
    const subscription = AppState.addEventListener('change', (state) => {
      if ('active' === state) {
        refresh();
      }
    });
    return () => subscription.remove();
  }, [refresh]);

  const toggle = async (channel: PushChannel, on: boolean) => {
    if (!sessionToken || !muted) {
      return;
    }
    setBusy(true);
    try {
      setMuted(await setChannelMuted(sessionToken, channel, !on));
    } catch (error) {
      console.warn(error);
      toast.error(t('notifications.failed'));
    } finally {
      setBusy(false);
    }
  };

  const allow = async () => {
    if (!sessionToken) {
      return;
    }
    const result = await enablePush(sessionToken).catch(() => 'unavailable' as const);
    if ('denied' === result) {
      confirmAction({
        title: t('notifications.denied_title'),
        message: t('notifications.denied_message'),
        confirmLabel: t('notifications.open_settings'),
        cancelLabel: t('common.cancel'),
        onConfirm: openSystemSettings,
      });
    }
    refresh();
  };

  if (!muted) {
    return <Spinner />;
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
    >
      <Text color="secondaryLabel" style={styles.lead}>
        {t('droid.notif_lead')}
      </Text>
      {permitted ? null : (
        <Section>
          <ListRow
            title={t('droid.notif_allow')}
            subtitle={reason ?? t('droid.notif_off')}
            disabled={offline}
            action
            onPress={() => void allow()}
          />
        </Section>
      )}
      <Section>
        {notifScreenRows(muted, permitted).map((row) => (
          <ListRow
            key={row.channel}
            title={t(row.title)}
            subtitle={reason ?? t(row.hint)}
            disabled={offline || row.disabled}
            onPress={
              offline || row.disabled || busy ? undefined : () => void toggle(row.channel, !row.on)
            }
            right={
              <Switch
                value={row.on}
                onValueChange={(on) => void toggle(row.channel, on)}
                disabled={offline || row.disabled || busy}
                // The brand's switch (B1 kit): plum track and cream knob when on, never green
                trackColor={{ true: colors.tintFill, false: colors.fill }}
                thumbColor={row.on ? colors.onTint : colors.secondaryLabel}
                accessibilityLabel={t(row.title)}
              />
            }
          />
        ))}
      </Section>
      <Section>
        <ListRow
          left={<Icon name={icons.notifications} />}
          title={t('droid.notif_system')}
          subtitle={t('droid.notif_system_hint')}
          right={<Icon name={icons.link} color={colors.secondaryLabel} />}
          onPress={openSystemSettings}
        />
      </Section>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.groupedBackground },
  content: { paddingTop: spacing[4], paddingBottom: spacing[8] },
  lead: { paddingHorizontal: spacing[5], paddingBottom: spacing[2] },
});

export default NotificationsScreen;
