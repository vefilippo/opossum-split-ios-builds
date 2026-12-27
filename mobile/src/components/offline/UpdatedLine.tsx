import React from 'react';
import { StyleSheet, View } from 'react-native';

import { Icon, Text } from '@/components/ui';
import { colors, layout, spacing } from '@/theme/tokens';

import { CLOCK_ICON } from './offlineIcons';

/** When the saved data on this screen is from ("Updated today at 09:41"). Nothing without a label. */
export const UpdatedLine: React.FC<{ label: string | null }> = ({ label }) =>
  label ? (
    <View style={styles.line}>
      <Icon name={CLOCK_ICON} size={16} color={colors.secondaryLabel} />
      <Text variant="footnote" style={styles.text}>
        {label}
      </Text>
    </View>
  ) : null;

const styles = StyleSheet.create({
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    marginHorizontal: layout.sectionMargin + spacing[1],
    marginBottom: spacing[2],
  },
  text: {
    flex: 1,
  },
});
