import React from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import { navigationBarColors } from '@/theme/tokens';

/** A short word in the accent at the end of an Account row: "New", "New reply" (2026-12-17). */
export const AccentPill: React.FC<{ label: string }> = ({ label }) => (
  <View style={styles.box}>
    <Text variant="caption1" weight="bold" style={styles.text}>
      {label}
    </Text>
  </View>
);

const styles = StyleSheet.create({
  box: {
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
    backgroundColor: navigationBarColors.indicator,
  },
  text: { color: navigationBarColors.icon },
});
