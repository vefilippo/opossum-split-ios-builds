import React, { forwardRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, type TextInputInstance, View } from 'react-native';

import { MAX_AMOUNT_CENTS, toUIString } from '~/utils/numbers';

import { Button, Icon, Section, Text, icons } from '@/components/ui';
import { haptics } from '@/lib/haptics';
import { useAddExpenseStore } from '@/store/addExpenseStore';
import { colors, layout, radii, spacing, typography } from '@/theme/tokens';

import {
  parseAmountInput,
  sanitizeAmountInput,
  showAmountInput,
  toggleAmountSign,
} from './amountInput';

/**
 * iPhone (E1): the currency as a button and the amount, big, on one line, then what it is in the
 * currency it settles in (`conversion`), and the refund toggle (the decimal pad has no minus key).
 */
export const AmountField = forwardRef<
  TextInputInstance,
  {
    isAmountTooLarge: boolean;
    autoFocus: boolean;
    onPressCurrency: () => void;
    conversion: React.ReactNode;
  }
>(({ isAmountTooLarge, autoFocus, onPressCurrency, conversion }, ref) => {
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
    <Section style={styles.section}>
      <View style={styles.container}>
        <View style={styles.row}>
          <Pressable
            onPress={onPressCurrency}
            accessibilityRole="button"
            accessibilityLabel={t('expense.select_currency')}
            accessibilityValue={{ text: currency }}
            style={({ pressed }) => [styles.currency, pressed ? styles.pressed : null]}
          >
            <Text variant="subheadline" weight="semibold">
              {currency}
            </Text>
            <Icon name={icons.popUp} size={11} weight="semibold" color={colors.secondaryLabel} />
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
        {conversion}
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
        {isAmountTooLarge ? (
          <Text variant="footnote" color="destructive">
            {t('expense.amount_too_large', { max: toUIString(MAX_AMOUNT_CENTS) })}
          </Text>
        ) : isRefund ? (
          <Text variant="footnote">{t('expense.refund_hint')}</Text>
        ) : null}
      </View>
    </Section>
  );
});
AmountField.displayName = 'AmountField';

const styles = StyleSheet.create({
  container: {
    alignItems: 'flex-start',
    gap: spacing[2],
    paddingHorizontal: layout.rowPadding,
    paddingVertical: spacing[3],
  },
  section: { marginBottom: spacing[4] },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  currency: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1],
    paddingHorizontal: spacing[3],
    minHeight: 36,
    borderRadius: radii.full,
    backgroundColor: colors.fill,
  },
  pressed: {
    opacity: 0.6,
  },
  amount: {
    ...typography.largeTitle,
    lineHeight: undefined,
    flex: 1,
    paddingVertical: spacing[1],
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
    color: colors.label,
  },
  invalid: {
    color: colors.destructive,
  },
});
