import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, Text, icons } from '@/components/ui';
import { useAddExpenseStore } from '@/store/addExpenseStore';
import { androidRadii } from '@/theme/shapes';
import { colors, spacing } from '@/theme/tokens';

import { groupField, groupFieldLabel } from './groupFieldView';
import { useGroupPicker } from './GroupPickerSheet';

/**
 * Android add expense, "Gruppo / Group" (B1 call 9): an outlined field with the group or the
 * people, opening the picker sheet. Locked for a group while editing (as on the website).
 */
export const GroupField: React.FC<{ isEditing: boolean; error?: boolean }> = ({
  isEditing,
  error,
}) => {
  const { t } = useTranslation();
  const group = useAddExpenseStore((s) => s.group);
  const participants = useAddExpenseStore((s) => s.participants);
  const currentUser = useAddExpenseStore((s) => s.currentUser);
  const open = useGroupPicker((s) => s.setOpen);

  const field = groupField({
    group,
    participants,
    currentUserId: currentUser?.id ?? -1,
    isEditing,
  });
  const locked = 'empty' !== field.kind && field.locked;
  const label = groupFieldLabel(field, (key, values) => String(t(key as never, values as never)));

  return (
    <View style={styles.wrap}>
      <Pressable
        disabled={locked}
        onPress={() => open(true)}
        accessibilityRole="button"
        accessibilityLabel={`${t('droid.group_field')}: ${label}`}
        accessibilityState={{ disabled: locked }}
        style={[styles.box, error ? styles.error : null]}
        android_ripple={{ color: colors.highlight }}
      >
        <Text variant="caption1" color="secondaryLabel" style={styles.label}>
          {t('droid.group_field')}
        </Text>
        <Icon
          name={locked ? icons.lock : 'group' === field.kind ? icons.groups : icons.person}
          size={22}
          color={colors.secondaryLabel}
        />
        <Text
          variant="body"
          weight={'empty' === field.kind ? undefined : 'semibold'}
          color={'empty' === field.kind ? 'placeholder' : 'label'}
          numberOfLines={1}
          style={styles.value}
        >
          {label}
        </Text>
        {locked ? null : <Icon name={icons.chevronDown} size={20} color={colors.secondaryLabel} />}
      </Pressable>
      {locked ? (
        <Text variant="footnote" color="secondaryLabel" style={styles.note}>
          {t('web.add.group_locked')}
        </Text>
      ) : error ? (
        <Text variant="footnote" color="negative" style={styles.note} accessibilityRole="alert">
          {t('droid.group_field_empty')}
        </Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { marginHorizontal: spacing[4], marginTop: spacing[5], marginBottom: spacing[4] },
  box: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingHorizontal: spacing[4],
    borderWidth: 1,
    borderColor: colors.secondaryLabel,
    borderRadius: androidRadii.field,
  },
  error: { borderColor: colors.negative, borderWidth: 2 },
  label: {
    position: 'absolute',
    top: -9,
    left: spacing[3],
    paddingHorizontal: spacing[1],
    backgroundColor: colors.groupedBackground,
  },
  value: { flex: 1 },
  note: { marginTop: spacing[1], marginHorizontal: spacing[4] },
});
