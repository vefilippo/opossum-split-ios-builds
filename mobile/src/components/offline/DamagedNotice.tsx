import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button, Card, Icon, ListRow, Text, icons } from '@/components/ui';
import { colors, layout, spacing } from '@/theme/tokens';

import { NoteBox } from './NoteBox';

/** On Balances: with no item left there is no other way to the message in the waiting list. */
export const DamagedRow: React.FC<{ onPress: () => void }> = ({ onPress }) => {
  const { t } = useTranslation();
  return (
    <Card flush style={styles.row}>
      <ListRow
        onPress={onPress}
        accessibilityLabel={t('offline.damaged_title')}
        left={<Icon name={icons.error} color={colors.destructive} />}
        title={<Text weight="bold">{t('offline.damaged_title')}</Text>}
        right={<Icon name={icons.chevronRight} />}
      />
    </Card>
  );
};

/** In the waiting list: some items may be missing from it, until the person has read this. */
export const DamagedNotice: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { t } = useTranslation();
  return (
    <View style={styles.notice}>
      <NoteBox
        icon={icons.error}
        alert
        title={t('offline.damaged_title')}
        body={t('offline.damaged')}
      />
      <Button title={t('offline.close')} variant="gray" onPress={onClose} />
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    marginHorizontal: layout.sectionMargin,
    marginBottom: spacing[3],
    borderWidth: 1,
    borderColor: colors.destructive,
  },
  notice: {
    gap: spacing[2],
    marginHorizontal: layout.sectionMargin,
    marginBottom: spacing[6],
  },
});
