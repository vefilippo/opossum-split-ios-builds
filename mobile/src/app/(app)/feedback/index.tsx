import { router } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { conversationRows } from '@/components/feedback/feedbackView';
import { EmptyState, Fab, FullScreenSpinner, Section, Text, icons, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { useNeedsConnection } from '@/lib/offline/useNeedsConnection';
import { colors, navigationBarColors, spacing } from '@/theme/tokens';

/**
 * Account → Mandaci un parere (2026-12-17, mockups/B1-android/feedback.html): your messages, newest
 * first, with the latest reply under each and a pink dot on one not read yet; Nuovo messaggio
 * writes another.
 */
const FeedbackList = () => {
  const { t, i18n } = useTranslation();
  const list = api.user.myFeedback.useQuery();
  const { reason } = useNeedsConnection();
  const day = (at: Date) =>
    new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'short' }).format(at);

  // Never kept on the phone, and offline the question would wait for ever
  if (!list.data && reason) {
    return <EmptyState icon={icons.feedback} title={reason} />;
  }
  if (list.isError) {
    return (
      <EmptyState
        icon={icons.feedback}
        title={t('droid.fb_failed')}
        actionLabel={t('common.retry')}
        onAction={() => void list.refetch()}
      />
    );
  }
  if (!list.data) {
    return <FullScreenSpinner />;
  }
  const rows = conversationRows(list.data);

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
        {0 === rows.length ? (
          <EmptyState
            icon={icons.feedback}
            title={t('droid.fb_empty')}
            description={t('droid.fb_empty_hint')}
          />
        ) : (
          <>
            <Text color="secondaryLabel" style={styles.lead}>
              {t('droid.fb_lead')}
            </Text>
            <Section>
              {rows.map((row) => (
                <Pressable
                  key={row.id}
                  accessibilityRole="button"
                  onPress={() => router.push(`/feedback/${row.id}`)}
                  android_ripple={{ color: colors.highlight }}
                  style={styles.row}
                >
                  <View style={styles.r1}>
                    {row.unread ? <View style={styles.dot} /> : null}
                    <Text weight="bold" numberOfLines={1} style={styles.title}>
                      {row.title}
                    </Text>
                    <Text variant="footnote" color="secondaryLabel">
                      {day(row.at)}
                    </Text>
                  </View>
                  {row.reply ? (
                    <Text variant="subheadline" color="secondaryLabel" numberOfLines={2}>
                      <Text
                        variant="subheadline"
                        weight={row.unread ? 'bold' : 'regular'}
                        color={row.unread ? 'label' : 'secondaryLabel'}
                      >
                        {row.unread ? t('droid.fb_new_reply') : t('droid.fb_team')}:{' '}
                      </Text>
                      {row.reply}
                    </Text>
                  ) : null}
                </Pressable>
              ))}
            </Section>
          </>
        )}
      </ScrollView>
      <Fab
        icon={icons.edit}
        label={t('droid.fb_new')}
        disabled={!!reason}
        onPress={() => (reason ? toast.info(reason) : router.push('/feedback/new'))}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.groupedBackground },
  content: { paddingTop: spacing[4], paddingBottom: 120 },
  lead: { paddingHorizontal: spacing[5], paddingBottom: spacing[3] },
  row: { paddingHorizontal: spacing[4], paddingVertical: spacing[3], gap: spacing[1] },
  r1: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  title: { flex: 1, minWidth: 0 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: navigationBarColors.indicator },
});

export default FeedbackList;
