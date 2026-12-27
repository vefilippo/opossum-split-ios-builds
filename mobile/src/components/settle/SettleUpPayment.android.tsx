import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, TextInput, View } from 'react-native';

import { Avatar, Icon, Section, Text, icons } from '@/components/ui';
import { androidRadii } from '@/theme/shapes';
import { colors, spacing, typography } from '@/theme/tokens';
import { sanitizeAmountInput, showAmountInput } from '~/utils/amountInput';

import { PaymentDate } from './PaymentDate';
import { type SettleUpPaymentProps } from './SettleUpPayment';

/**
 * Android settle up, in the sheet (B1 shot group-settle): "Da te a Giulia" with the two avatars,
 * then "Importo" with the currency and an outlined amount field, then the day it was paid.
 */
export const SettleUpPayment: React.FC<SettleUpPaymentProps> = ({
  currentUser,
  friend,
  isCurrentUserPaying,
  currency,
  amount,
  onAmountChange,
  onAmountFocus,
  amountRef,
  amountError,
  date,
  onDateChange,
  balance,
  children,
}) => {
  const { t, i18n } = useTranslation();
  const payer = isCurrentUserPaying ? currentUser : friend;
  const receiver = isCurrentUserPaying ? friend : currentUser;
  const friendName = friend.name ?? friend.email ?? '';

  return (
    <View>
      <View style={styles.pair}>
        <Avatar name={payer.name} email={payer.email} image={payer.image} size={32} />
        <Icon name={icons.chevronRight} size={20} color={colors.secondaryLabel} />
        <Avatar name={receiver.name} email={receiver.email} image={receiver.image} size={32} />
        <Text weight="semibold" style={styles.pairText} numberOfLines={1}>
          {isCurrentUserPaying
            ? t('fx.settle.pair', { name: friendName })
            : t('balances.settle.is_paying_you', { name: friendName })}
        </Text>
      </View>
      {balance}
      <View style={styles.amountBlock}>
        <Text variant="subheadline" weight="semibold" style={styles.label}>
          {t('fx.settle.amount')}
        </Text>
        <View style={styles.row}>
          <View style={styles.currency}>
            <Text variant="title3" weight="semibold">
              {currency.toUpperCase()}
            </Text>
          </View>
          <TextInput
            ref={amountRef}
            value={showAmountInput(amount, i18n.language)}
            onChangeText={(text) => onAmountChange(sanitizeAmountInput(text))}
            onFocus={onAmountFocus}
            keyboardType="decimal-pad"
            inputMode="decimal"
            selectionColor={colors.tint}
            cursorColor={colors.tint}
            placeholder="0"
            placeholderTextColor={colors.placeholder}
            accessibilityLabel={t('balances.settle.amount')}
            style={[styles.amount, amountError ? styles.invalid : null]}
            selectTextOnFocus
          />
        </View>
        {amountError ? (
          <Text variant="footnote" color="destructive" style={styles.error}>
            {amountError}
          </Text>
        ) : null}
      </View>
      {children}
      <Section>
        <PaymentDate value={date} onChange={onDateChange} />
      </Section>
    </View>
  );
};

const styles = StyleSheet.create({
  pair: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    paddingHorizontal: spacing[4],
    paddingBottom: spacing[3],
  },
  pairText: { flex: 1, marginLeft: spacing[1] },
  amountBlock: { paddingHorizontal: spacing[4], paddingBottom: spacing[4] },
  label: { marginBottom: spacing[2] },
  row: { flexDirection: 'row', gap: spacing[3] },
  currency: {
    minWidth: 76,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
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
  error: { marginTop: spacing[1] },
});
