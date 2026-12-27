import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button, Card, Icon, Text } from '@/components/ui';
import { layout, spacing } from '@/theme/tokens';

import { NOT_HERE_ICON } from './offlineIcons';

export interface NotOnPhoneProps {
  /** What was never loaded; an expense has its own words. */
  kind?: 'page' | 'expense';
  onRetry?: () => void;
}

/** Offline, on something never opened with a connection: what to do, instead of an error. */
export const NotOnPhone: React.FC<NotOnPhoneProps> = ({ kind = 'page', onRetry }) => {
  const { t } = useTranslation();
  return (
    <Card style={styles.card}>
      <Icon name={NOT_HERE_ICON} size={40} />
      <View style={styles.text}>
        <Text variant="title2" align="center" accessibilityRole="header">
          {t('offline.not_here_title')}
        </Text>
        <Text variant="callout" color="secondaryLabel" align="center">
          {'expense' === kind ? t('offline.not_here_expense') : t('offline.not_here')}
        </Text>
      </View>
      {onRetry ? <Button title={t('offline.retry')} variant="gray" onPress={onRetry} /> : null}
    </Card>
  );
};

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    gap: spacing[3],
    marginHorizontal: layout.sectionMargin,
    marginTop: spacing[10],
    paddingVertical: spacing[8],
  },
  text: {
    gap: spacing[2],
  },
});
