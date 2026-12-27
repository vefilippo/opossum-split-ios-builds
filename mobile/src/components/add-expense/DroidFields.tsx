import React, { forwardRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, type TextInputInstance, View } from 'react-native';

import { MAX_AMOUNT_CENTS, toUIString } from '~/utils/numbers';

import { CategoryIcon } from '@/components/expense';
import { Button, Icon, PopUpButton, Text, icons } from '@/components/ui';
import { haptics } from '@/lib/haptics';
import { useAddExpenseStore } from '@/store/addExpenseStore';
import { androidRadii } from '@/theme/shapes';
import { colors, spacing, typography } from '@/theme/tokens';

import {
  parseAmountInput,
  sanitizeAmountInput,
  showAmountInput,
  toggleAmountSign,
} from './amountInput';
import { useCategoryActions } from './DetailRows';

/**
 * Android add expense, first: "Importo / Amount", the currency button and a large outlined amount
 * field side by side (B1 shot add-rate). The refund toggle stays (the decimal pad has no minus).
 */
export const DroidAmountField = forwardRef<
  TextInputInstance,
  { isAmountTooLarge: boolean; autoFocus: boolean; onPressCurrency: () => void }
>(({ isAmountTooLarge, autoFocus, onPressCurrency }, ref) => {
  const { t, i18n } = useTranslation();
  const amountStr = useAddExpenseStore((s) => s.amountStr);
  const currency = useAddExpenseStore((s) => s.currency);
  const { setAmount, setAmountStr } = useAddExpenseStore((s) => s.actions);
  const isRefund = amountStr.startsWith('-');

  const onChangeAmount = (text: string) => {
    const cleaned = sanitizeAmountInput(text);
    setAmountStr(cleaned);
    setAmount(parseAmountInput(cleaned));
  };

  return (
    <View style={styles.block}>
      <Text variant="subheadline" weight="semibold" style={styles.heading}>
        {t('fx.settle.amount')}
      </Text>
      <View style={styles.row}>
        <Pressable
          onPress={onPressCurrency}
          accessibilityRole="button"
          accessibilityLabel={t('expense.select_currency')}
          accessibilityValue={{ text: currency }}
          android_ripple={{ color: colors.highlight }}
          style={styles.currency}
        >
          <Text variant="title3" weight="semibold">
            {currency}
          </Text>
          <Icon name={icons.chevronDown} size={18} color={colors.secondaryLabel} />
        </Pressable>
        <TextInput
          ref={ref}
          value={showAmountInput(amountStr, i18n.language)}
          onChangeText={onChangeAmount}
          placeholder={t('expense.amount_hero_placeholder')}
          placeholderTextColor={colors.placeholder}
          selectionColor={colors.tint}
          cursorColor={colors.tint}
          keyboardType="decimal-pad"
          autoFocus={autoFocus}
          accessibilityLabel={t('expense.amount_placeholder')}
          accessibilityHint={currency}
          style={[styles.amount, isAmountTooLarge ? styles.invalid : null]}
        />
      </View>
      <View style={styles.refundRow}>
        <Button
          size="small"
          variant={isRefund ? 'tinted' : 'gray'}
          icon={icons.refund}
          title={t('expense.refund')}
          onPress={() => {
            haptics.selection();
            onChangeAmount(toggleAmountSign(amountStr));
          }}
          accessibilityLabel={t('expense.toggle_refund')}
          accessibilityRole="switch"
          accessibilityState={{ checked: isRefund }}
        />
      </View>
      {isAmountTooLarge ? (
        <Text variant="footnote" color="destructive" style={styles.hint}>
          {t('expense.amount_too_large', { max: toUIString(MAX_AMOUNT_CENTS) })}
        </Text>
      ) : isRefund ? (
        <Text variant="footnote" style={styles.hint}>
          {t('expense.refund_hint')}
        </Text>
      ) : null}
    </View>
  );
});
DroidAmountField.displayName = 'DroidAmountField';

/** "Per cosa / What for": an outlined field with the category button inside it, at the start. */
export const WhatForField = forwardRef<TextInputInstance>((_, ref) => {
  const { t } = useTranslation();
  const description = useAddExpenseStore((s) => s.description);
  const category = useAddExpenseStore((s) => s.category);
  const { setDescription, setCategory } = useAddExpenseStore((s) => s.actions);
  const actions = useCategoryActions();

  return (
    <View style={styles.outlined}>
      <Text variant="caption1" color="secondaryLabel" style={styles.floating}>
        {t('droid.what_for')}
      </Text>
      <PopUpButton
        title={t('expense.choose_category')}
        value={
          <View style={styles.categoryChip}>
            <CategoryIcon category={category} color={colors.label} size={20} />
          </View>
        }
        actions={actions}
        onSelect={setCategory}
      />
      <TextInput
        ref={ref}
        value={description}
        onChangeText={setDescription}
        placeholder={t('expense.description_placeholder')}
        placeholderTextColor={colors.placeholder}
        selectionColor={colors.tint}
        cursorColor={colors.tint}
        returnKeyType="done"
        submitBehavior="blurAndSubmit"
        autoCapitalize="sentences"
        accessibilityLabel={t('droid.what_for')}
        style={styles.description}
      />
    </View>
  );
});
WhatForField.displayName = 'WhatForField';

const styles = StyleSheet.create({
  block: { marginHorizontal: spacing[4], marginTop: spacing[2], marginBottom: spacing[3] },
  heading: { marginBottom: spacing[2] },
  row: { flexDirection: 'row', gap: spacing[3] },
  currency: {
    minWidth: 76,
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[1],
    paddingHorizontal: spacing[2],
    borderWidth: 1,
    borderColor: colors.secondaryLabel,
    borderRadius: androidRadii.field,
  },
  amount: {
    ...typography.title1,
    lineHeight: undefined,
    flex: 1,
    height: 64,
    paddingHorizontal: spacing[4],
    borderWidth: 1,
    borderColor: colors.secondaryLabel,
    borderRadius: androidRadii.field,
    fontVariant: ['tabular-nums'],
    color: colors.label,
  },
  invalid: { color: colors.destructive, borderColor: colors.destructive },
  refundRow: { flexDirection: 'row', marginTop: spacing[2] },
  hint: { marginTop: spacing[1] },
  outlined: {
    marginHorizontal: spacing[4],
    marginTop: spacing[5],
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    paddingHorizontal: spacing[3],
    borderWidth: 1,
    borderColor: colors.secondaryLabel,
    borderRadius: androidRadii.field,
  },
  floating: {
    position: 'absolute',
    top: -9,
    left: spacing[3],
    paddingHorizontal: spacing[1],
    backgroundColor: colors.groupedBackground,
  },
  categoryChip: {
    width: 36,
    height: 36,
    borderRadius: androidRadii.chip,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.fill,
  },
  description: { ...typography.body, flex: 1, color: colors.label, paddingVertical: spacing[3] },
});
