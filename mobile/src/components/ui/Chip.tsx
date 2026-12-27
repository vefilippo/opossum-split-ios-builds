import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { androidRadii } from '@/theme/shapes';
import { colors, spacing } from '@/theme/tokens';

import { Icon, icons } from './Icon';
import { Text } from './Text';

/**
 * Material filter chip with Opossum shapes (B1 calls 6 and 12): 8 dp corners; selected is the
 * tinted surface with a 2 dp outline in the text colour and a check, never pink (it sits next to
 * amounts).
 */
export const Chip: React.FC<{
  label: string;
  selected: boolean;
  onPress: () => void;
  leading?: React.ReactNode;
  disabled?: boolean;
  check?: boolean;
}> = ({ label, selected, onPress, leading, disabled, check = !leading }) => (
  <Pressable
    onPress={onPress}
    disabled={disabled}
    accessibilityRole="button"
    accessibilityState={{ selected, disabled }}
    android_ripple={{ color: colors.highlight }}
    style={[styles.chip, selected ? styles.selected : null, disabled ? styles.disabled : null]}
  >
    {selected && check ? <Icon name={icons.check} size={16} color={colors.label} /> : null}
    {leading}
    <Text variant="subheadline" weight="semibold" numberOfLines={1}>
      {label}
    </Text>
  </Pressable>
);

/** Chips that wrap onto more lines. */
export const ChipRow: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <View style={styles.row}>{children}</View>
);

const styles = StyleSheet.create({
  chip: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    paddingHorizontal: spacing[3],
    borderWidth: 1,
    borderColor: colors.secondaryLabel,
    borderRadius: androidRadii.chip,
  },
  selected: { backgroundColor: colors.fill, borderWidth: 2, borderColor: colors.label },
  disabled: { opacity: 0.5 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
});
