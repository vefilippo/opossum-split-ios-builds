import { isToday } from 'date-fns';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { OfflineNote, WaitingPaymentNotice, waitingText } from '@/components/offline';
import { NoteBox } from '@/components/offline/NoteBox';
import { STATE_ICONS } from '@/components/offline/offlineIcons';
import { waitingAmount } from '@/components/offline/waitingText';
import { MoneyWithWord, Text } from '@/components/ui';
import { getDeviceLocale } from '@/i18n';
import { formatDate } from '@/lib/dates';
import { isLocked } from '@/lib/offline/outboxState';
import { type OutboxItem } from '@/lib/offline/types';
import { useOutbox } from '@/lib/offline/useOutbox';
import { useIsOffline } from '@/lib/offline/useUpdatedAt';
import { layout, spacing } from '@/theme/tokens';

import { paymentsAlreadyWaiting } from './waitingPayment';

/**
 * "Based on balances from today at 09:41.", offline or once a refresh failed, also while it is
 * tried again. Else null. Like `useUpdatedLabel`.
 */
export const useSettleUpdatedLabel = ({
  dataUpdatedAt,
  isError,
  failureCount,
}: {
  dataUpdatedAt: number;
  isError: boolean;
  failureCount: number;
}): string | null => {
  const { t } = useTranslation();
  const offline = useIsOffline();

  const failed = isError || 0 < failureCount;
  if ((!offline && !failed) || !dataUpdatedAt) {
    return null;
  }

  const at = new Date(dataUpdatedAt);
  const time = new Intl.DateTimeFormat(getDeviceLocale(), {
    hour: '2-digit',
    minute: '2-digit',
  }).format(at);
  return isToday(at)
    ? t('offline.settle_updated_today', { time })
    : t('offline.settle_updated_on', { date: formatDate(at), time });
};

/**
 * Payments with this person, waiting or refused, that the balance leaves out. The list stands still while
 * saving: the payment being saved is in the outbox too, and must not warn about itself.
 */
export const useWaitingPayments = (
  personId: number | undefined,
  groupId: number | null,
  saving: boolean,
) => {
  const items = useOutbox((state) => state.items);
  const current = useMemo(
    () => (undefined === personId ? [] : paymentsAlreadyWaiting(items, personId, groupId)),
    [items, personId, groupId],
  );
  const [shown, setShown] = useState(current);
  if (!saving && shown !== current) {
    setShown(current);
  }
  return shown;
};

/** Above the payment: saving works without a connection, and what is already waiting. */
export const SettleNotes: React.FC<{ waiting?: OutboxItem[] }> = ({ waiting }) => (
  <>
    {useIsOffline() ? <OfflineNote kind="payment" /> : null}
    {waiting?.map((item) =>
      isLocked(item) ? (
        <MaybeSavedNotice key={item.key} item={item} />
      ) : (
        <WaitingPaymentNotice key={item.key} item={item} />
      ),
    )}
  </>
);

/** Sent without an answer yet: the balance below may include it already. */
const MaybeSavedNotice: React.FC<{ item: OutboxItem }> = ({ item }) => {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  return (
    <NoteBox
      icon={STATE_ICONS[item.state]}
      title={`${waitingText(item, t, lang).title} · ${waitingAmount(item, lang)}`}
      body={t('offline.sheet_check_title_payment')}
      style={styles.notice}
    />
  );
};

/**
 * The balance the payment is for and when it is from: on Android when the notes talk about it, on
 * iPhone always.
 */
export const SettleBalance: React.FC<{
  cents: number;
  currency: string;
  name: string;
  updated: string | null;
}> = ({ cents, currency, name, updated }) => (
  <View style={styles.balance}>
    <MoneyWithWord cents={cents} currency={currency} kind="you" name={name} layout="inline" />
    {updated ? (
      <Text variant="footnote" color="secondaryLabel">
        {updated}
      </Text>
    ) : null}
  </View>
);

const styles = StyleSheet.create({
  notice: {
    marginHorizontal: layout.sectionMargin,
    marginBottom: spacing[4],
  },
  balance:
    'ios' === Platform.OS
      ? { gap: spacing[1], alignItems: 'center' }
      : {
          gap: spacing[1],
          paddingHorizontal: layout.sectionMargin,
          paddingBottom: spacing[4],
        },
});
