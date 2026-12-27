import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { type OutboxItem } from '@/lib/offline/types';
import { layout, spacing } from '@/theme/tokens';

import { NoteBox } from './NoteBox';
import { STATE_ICONS } from './offlineIcons';
import { paymentNotice } from './waitingText';

/** Settle up, when a payment with the same person already waits or was refused: a warning, never a block. */
export const WaitingPaymentNotice: React.FC<{ item: OutboxItem }> = ({ item }) => {
  const { t, i18n } = useTranslation();
  const { title, body } = paymentNotice(item, t, i18n.language);
  return (
    <NoteBox
      icon={STATE_ICONS[item.state]}
      title={title}
      body={body}
      alert={'refused' === item.state}
      style={styles.notice}
    />
  );
};

const styles = StyleSheet.create({
  notice: {
    marginHorizontal: layout.sectionMargin,
    marginBottom: spacing[4],
  },
});
