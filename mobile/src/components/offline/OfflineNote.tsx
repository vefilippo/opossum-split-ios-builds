import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { layout, spacing } from '@/theme/tokens';

import { NoteBox } from './NoteBox';
import { CLOCK_ICON } from './offlineIcons';

/** Above the expense form and settle up with no connection: saving still works. */
export const OfflineNote: React.FC<{ kind: 'expense' | 'payment' }> = ({ kind }) => {
  const { t } = useTranslation();
  return <NoteBox icon={CLOCK_ICON} body={t(`offline.note_${kind}`)} style={styles.note} />;
};

const styles = StyleSheet.create({
  note: {
    marginHorizontal: layout.sectionMargin,
    marginBottom: spacing[4],
  },
});
