import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { create } from 'zustand';

import { Button, Sheet, SheetHeader } from '@/components/ui';
import { useAddExpenseStore } from '@/store/addExpenseStore';
import { spacing } from '@/theme/tokens';

import { pickerClosesOn } from './groupFieldView';
import { ParticipantsInput } from './ParticipantsInput';
import { SelectUserOrGroup } from './SelectUserOrGroup';

/**
 * Whether the Group field's sheet is open. Kept apart from the add-expense store, which is the
 * website's own and stays unchanged.
 */
export const useGroupPicker = create<{ open: boolean; setOpen: (open: boolean) => void }>(
  (set) => ({ open: false, setOpen: (open) => set({ open }) }),
);

/**
 * Add expense: the website's "with you and" picker (friends, groups, add by email) in a
 * tall sheet. A group is the whole answer and closes it; people can be added one after another,
 * then Done.
 */
export const GroupPickerSheet: React.FC<{ isEditing: boolean }> = ({ isEditing }) => {
  const { t } = useTranslation();
  const open = useGroupPicker((s) => s.open);
  const setOpen = useGroupPicker((s) => s.setOpen);
  const groupId = useAddExpenseStore((s) => s.group?.id);
  const before = useRef(groupId);

  // Closes once a group is picked while the sheet is open
  useEffect(() => {
    if (open && groupId && groupId !== before.current && pickerClosesOn('group')) {
      setOpen(false);
    }
    before.current = groupId;
  }, [groupId, open, setOpen]);

  return (
    <Sheet visible={open} onClose={() => setOpen(false)} size="large" padded={false}>
      {'ios' === Platform.OS ? (
        <SheetHeader
          title={t('droid.group_field_empty')}
          confirm={{ label: t('expense.done'), onPress: () => setOpen(false) }}
        />
      ) : null}
      <ScrollView
        style={styles.fill}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <ParticipantsInput isEditing={isEditing} />
        <SelectUserOrGroup />
      </ScrollView>
      {'ios' === Platform.OS ? null : (
        <View style={styles.footer}>
          <Button title={t('droid.done')} size="large" onPress={() => setOpen(false)} />
        </View>
      )}
    </Sheet>
  );
};

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingBottom: spacing[4] },
  footer: { paddingHorizontal: spacing[4], paddingBottom: spacing[6], paddingTop: spacing[2] },
});
