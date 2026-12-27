import * as Crypto from 'expo-crypto';
import { useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { conversationBubbles } from '@/components/feedback/feedbackView';
import { EmptyState, FullScreenSpinner, Icon, Text, icons, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { useNeedsConnection } from '@/lib/offline/useNeedsConnection';
import { useKeyboardInset } from '@/lib/useKeyboardInset';
import { colors, spacing } from '@/theme/tokens';

/**
 * One feedback conversation (2026-12-17): bubbles, yours on the right and Opossum Split's on the
 * left, and a box to answer. Opening it marks the replies as read.
 */
const FeedbackThread = () => {
  const { t, i18n } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const utils = api.useUtils();
  const list = api.user.myFeedback.useQuery();
  const conversation = list.data?.find((c) => c.id === id);
  const seen = api.user.feedbackSeen.useMutation({
    onSuccess: () =>
      void Promise.all([
        utils.user.feedbackUnread.invalidate(),
        utils.user.myFeedback.invalidate(),
      ]),
  });
  const answer = api.user.feedbackAnswer.useMutation();
  const { disabled: offline, reason } = useNeedsConnection();
  const [draft, setDraft] = useState('');
  // One key per draft: a retry of the same text never saves it twice
  const key = useRef(Crypto.randomUUID());
  const keyboard = useKeyboardInset();
  const scroll = useRef<ScrollViewInstance>(null);
  const unread = conversation?.unread;

  useEffect(() => {
    if (unread && id) {
      seen.mutate({ feedbackId: id });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, unread]);

  // A failed load, or a conversation that isn't yours (or no longer listed): never an endless spinner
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
  if (list.data && !conversation) {
    return <EmptyState icon={icons.feedback} title={t('droid.fb_empty')} />;
  }
  if (!conversation) {
    return <FullScreenSpinner />;
  }
  const when = (at: Date) =>
    new Intl.DateTimeFormat(i18n.language, {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(at);

  const send = async () => {
    try {
      await answer.mutateAsync({
        feedbackId: conversation.id,
        message: draft.trim(),
        clientKey: key.current,
      });
      setDraft('');
      key.current = Crypto.randomUUID();
      await utils.user.myFeedback.invalidate();
      scroll.current?.scrollToEnd({ animated: true });
    } catch {
      toast.error(t('droid.fb_failed'));
    }
  };
  const canSend = !offline && 0 < draft.trim().length && !answer.isLoading;

  return (
    <View style={[styles.screen, { paddingBottom: keyboard }]}>
      <ScrollView
        ref={scroll}
        contentContainerStyle={styles.chat}
        onContentSizeChange={() => scroll.current?.scrollToEnd()}
      >
        {conversationBubbles(conversation).map((b) => (
          <View key={b.id} style={[styles.bubble, 'right' === b.side ? styles.me : styles.them]}>
            {'left' === b.side ? (
              <Text variant="caption1" weight="bold" color="secondaryLabel">
                {t('droid.fb_team')}
              </Text>
            ) : null}
            <Text>{b.text}</Text>
            <Text variant="caption1" color="secondaryLabel">
              {'right' === b.side ? `${t('droid.fb_you')} · ` : ''}
              {when(b.at)}
            </Text>
          </View>
        ))}
      </ScrollView>
      {reason ? (
        <Text variant="footnote" color="secondaryLabel" align="center">
          {reason}
        </Text>
      ) : null}
      <View style={styles.composer}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder={t('droid.fb_answer')}
          placeholderTextColor={colors.secondaryLabel}
          multiline
          style={styles.input}
          accessibilityLabel={t('droid.fb_answer')}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('droid.fb_send')}
          disabled={!canSend}
          onPress={() => void send()}
          style={[styles.send, canSend ? null : styles.off]}
        >
          <Icon name={icons.send} size={22} color={colors.onTint} />
        </Pressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  chat: { padding: spacing[4], gap: spacing[3] },
  bubble: { maxWidth: '82%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18, gap: 4 },
  me: {
    alignSelf: 'flex-end',
    backgroundColor: colors.secondaryGroupedBackground,
    borderBottomRightRadius: 6,
  },
  them: {
    alignSelf: 'flex-start',
    backgroundColor: colors.groupedBackground,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.separator,
    borderBottomLeftRadius: 6,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing[2],
    paddingHorizontal: spacing[3],
    paddingTop: spacing[2],
    paddingBottom: spacing[6],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.separator,
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 140,
    paddingHorizontal: spacing[4],
    paddingVertical: 10,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.separator,
    color: colors.label,
    fontSize: 15,
  },
  send: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.tintFill,
  },
  off: { opacity: 0.4 },
});

export default FeedbackThread;
