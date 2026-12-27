import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Sheet, Text } from '@/components/ui';
import { colors, radii, spacing } from '@/theme/tokens';

export interface FilterSheetProps {
  visible: boolean;
  onClose: () => void;
  options: { key: string; label: string }[];
  selected: string | null;
  /** A category key, or null to show everything again. */
  onSelect: (key: string | null) => void;
}

/** The categories found in the list, as chips: tap one to filter, tap it again to clear. */
export const FilterSheet: React.FC<FilterSheetProps> = ({
  visible,
  onClose,
  options,
  selected,
  onSelect,
}) => {
  const { t } = useTranslation();
  return (
    <Sheet visible={visible} onClose={onClose} title={t('web.search.filter')}>
      <View style={styles.chips}>
        {options.map((option) => {
          const isSelected = option.key === selected;
          return (
            <Pressable
              key={option.key}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              onPress={() => {
                onSelect(isSelected ? null : option.key);
                onClose();
              }}
              style={[styles.chip, isSelected ? styles.chipOn : null]}
            >
              <Text variant="subheadline" weight="bold" color={isSelected ? 'onTint' : 'label'}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </Sheet>
  );
};

const styles = StyleSheet.create({
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[2],
    paddingVertical: spacing[3],
  },
  chip: {
    height: 36,
    justifyContent: 'center',
    paddingHorizontal: spacing[4],
    borderRadius: radii.full,
    backgroundColor: colors.fill,
  },
  chipOn: {
    backgroundColor: colors.tintFill,
  },
});
