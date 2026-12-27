import { router } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { unseenEntries } from '~/lib/whatsNew';

import { ListRow, Section, SettingsIcon, icons } from '@/components/ui';
import { AccentPill } from './AccentPill';
import { useChangelog, useWhatsNewState } from '@/lib/whatsNew';
import { colors } from '@/theme/tokens';

/**
 * Account's "What's new": the newest unseen update and a dot until the list is opened. On iPhone a
 * row of the first section (E1), with a "New" pill.
 */
export const WhatsNewRow = () => {
  const { t } = useTranslation();
  const { data: entries = [] } = useChangelog();
  const state = useWhatsNewState();
  const unseen = state ? unseenEntries(entries, state) : [];
  const [first] = unseen;

  if ('ios' === Platform.OS) {
    return (
      <ListRow
        left={<SettingsIcon name={icons.sparkles} color="teal" />}
        title={t('whats_new.title')}
        right={first ? <AccentPill label={t('whats_new.tag_new')} /> : undefined}
        accessory="chevron"
        accessibilityLabel={[t('whats_new.title'), first ? t('whats_new.unseen') : null]
          .filter(Boolean)
          .join('. ')}
        onPress={() => router.push('/whats-new')}
      />
    );
  }

  return (
    <Section>
      <ListRow
        left={<SettingsIcon name={icons.sparkles} color="teal" />}
        title={t('whats_new.title')}
        subtitle={
          first
            ? 1 < unseen.length
              ? t('whats_new.row_more', { title: first.title, count: unseen.length - 1 })
              : first.title
            : undefined
        }
        right={
          first ? (
            <View style={styles.dot} accessible accessibilityLabel={t('whats_new.unseen')} />
          ) : undefined
        }
        accessory="chevron"
        onPress={() => router.push('/whats-new')}
      />
    </Section>
  );
};

const styles = StyleSheet.create({
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.tint,
  },
});
