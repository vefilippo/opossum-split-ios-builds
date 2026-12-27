import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button, Text } from '@/components/ui';
import { spacing } from '@/theme/tokens';

/** "No expenses match your search", with the button that clears the text and the category. */
export const NoMatchingExpenses: React.FC<{ onClear: () => void }> = ({ onClear }) => {
  const { t } = useTranslation();
  return (
    <View style={styles.box}>
      <Text variant="subheadline" color="secondaryLabel" align="center">
        {t('web.search.no_matches')}
      </Text>
      <Button title={t('web.search.clear')} variant="gray" size="small" onPress={onClear} />
    </View>
  );
};

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
    gap: spacing[3],
    paddingVertical: spacing[8],
  },
});
