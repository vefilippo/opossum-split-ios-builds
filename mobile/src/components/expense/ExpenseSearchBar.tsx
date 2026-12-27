import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, type TextInputInstance, View } from 'react-native';

import { Icon, Text, icons } from '@/components/ui';
import { colors, radii, spacing, typography } from '@/theme/tokens';
import { type ExpenseFilter, MAX_SEARCH_LENGTH } from '~/utils/expenseSearch';

import { FilterSheet } from './FilterSheet';

export interface ExpenseSearchBarProps {
  onChange: (filter: ExpenseFilter) => void;
  options: { key: string; label: string }[];
}

/**
 * The search field above an expense list and, when the list has more than one category, a
 * "Filter" chip that opens the categories (mockups group-search, group-nomatch). It keeps its own
 * text, so typing re-renders only the bar.
 */
export const ExpenseSearchBar: React.FC<ExpenseSearchBarProps> = ({ onChange, options }) => {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<ExpenseFilter>({ query: '', category: null });
  const [sheetOpen, setSheetOpen] = useState(false);
  const input = useRef<TextInputInstance>(null);

  const update = (next: ExpenseFilter) => {
    setFilter(next);
    onChange(next);
  };
  const chosen = options.find((option) => option.key === filter.category);

  return (
    <View style={styles.row}>
      <View style={[styles.field, filter.query ? styles.fieldOn : null]}>
        <Icon name={icons.search} size={20} color={colors.secondaryLabel} />
        <TextInput
          ref={input}
          value={filter.query}
          onChangeText={(query) => update({ ...filter, query })}
          placeholder={t('web.search.placeholder')}
          accessibilityLabel={t('web.search.placeholder')}
          placeholderTextColor={colors.placeholder}
          selectionColor={colors.tint}
          cursorColor={colors.tint}
          maxLength={MAX_SEARCH_LENGTH}
          autoCorrect={false}
          returnKeyType="search"
          enterKeyHint="search"
          style={styles.input}
        />
        {filter.query ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('web.search.clear')}
            hitSlop={8}
            onPress={() => {
              update({ ...filter, query: '' });
              input.current?.focus();
            }}
          >
            <Icon name={icons.close} size={20} color={colors.secondaryLabel} />
          </Pressable>
        ) : null}
      </View>
      {1 < options.length ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => setSheetOpen(true)}
          style={[styles.chip, chosen ? styles.chipOn : null]}
        >
          <Icon name={icons.filter} size={18} color={colors.label} />
          <Text variant="subheadline" weight="bold" numberOfLines={1}>
            {chosen?.label ?? t('web.search.filter')}
          </Text>
        </Pressable>
      ) : null}
      <FilterSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        options={options}
        selected={filter.category}
        onSelect={(category) => update({ ...filter, category })}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  field: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    height: 48,
    paddingHorizontal: spacing[3],
    borderRadius: radii.field,
    borderWidth: 1.5,
    borderColor: colors.separator,
  },
  fieldOn: {
    borderWidth: 2,
    borderColor: colors.label,
  },
  input: {
    ...typography.body,
    lineHeight: undefined,
    flex: 1,
    color: colors.label,
    paddingVertical: 0,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1],
    maxWidth: 160,
    height: 48,
    paddingHorizontal: spacing[4],
    borderRadius: radii.full,
    borderWidth: 1.5,
    borderColor: colors.separator,
  },
  chipOn: {
    backgroundColor: colors.fill,
  },
});
