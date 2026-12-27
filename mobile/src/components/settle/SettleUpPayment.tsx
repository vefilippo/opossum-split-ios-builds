import React, { type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, type TextInputInstance, View } from 'react-native';

import { Avatar, Icon, Section, Text, icons } from '@/components/ui';
import { colors, fontWeights, layout, radii, spacing, typography } from '@/theme/tokens';
import { sanitizeAmountInput, showAmountInput } from '~/utils/amountInput';

import { PaymentDate } from './PaymentDate';

type PaymentUser = { name?: string | null; email?: string | null; image?: string | null };

export interface SettleUpPaymentProps {
  currentUser: PaymentUser;
  friend: PaymentUser;
  isCurrentUserPaying: boolean;
  currency: string;
  /** iPhone: the currency next to the amount can be changed. */
  onPressCurrency?: () => void;
  amount: string;
  onAmountChange: (amount: string) => void;
  onAmountFocus?: () => void;
  /** Focused when Save finds the amount invalid. */
  amountRef?: RefObject<TextInputInstance | null>;
  /** Set when the amount can't be saved. */
  amountError?: string | null;
  date: string;
  onDateChange: (date: string) => void;
  /** The balance it is for, under who pays whom. */
  balance?: React.ReactNode;
  /** Shown between the amount and the date, e.g. where the payment goes. */
  children?: React.ReactNode;
}

/**
 * iPhone (E1): who pays whom, the balance it is for, then the currency and a big editable amount on
 * one line, what's in `children`, and the day it was paid. Android has its own. Shared by
 * the friend and group settle-up flows, like the web's src/components/Friend/SettleUpPayment.tsx.
 */
export const SettleUpPayment: React.FC<SettleUpPaymentProps> = ({
  currentUser,
  friend,
  isCurrentUserPaying,
  currency,
  onPressCurrency,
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
      <View style={styles.hero}>
        <View style={styles.avatars}>
          <Avatar name={payer.name} email={payer.email} image={payer.image} size={56} />
          <Icon name={icons.arrowRight} size={20} color={colors.tertiaryLabel} weight="semibold" />
          <Avatar name={receiver.name} email={receiver.email} image={receiver.image} size={56} />
        </View>
        <Text weight="semibold" align="center">
          {isCurrentUserPaying
            ? t('fx.settle.pair', { name: friendName })
            : t('balances.settle.is_paying_you', { name: friendName })}
        </Text>
        {balance}
      </View>
      <Section style={styles.amountSection}>
        <View style={styles.amountRow}>
          <Pressable
            onPress={onPressCurrency}
            disabled={!onPressCurrency}
            accessibilityRole={onPressCurrency ? 'button' : undefined}
            accessibilityLabel={onPressCurrency ? t('expense.select_currency') : undefined}
            accessibilityValue={onPressCurrency ? { text: currency } : undefined}
            style={({ pressed }) => [styles.currency, pressed ? styles.pressed : null]}
          >
            <Text variant="subheadline" weight="semibold">
              {currency.toUpperCase()}
            </Text>
            {onPressCurrency ? (
              <Icon name={icons.popUp} size={11} weight="semibold" color={colors.secondaryLabel} />
            ) : null}
          </Pressable>
          <TextInput
            ref={amountRef}
            value={showAmountInput(amount, i18n.language)}
            onChangeText={(text) => onAmountChange(sanitizeAmountInput(text))}
            onFocus={onAmountFocus}
            keyboardType="decimal-pad"
            inputMode="decimal"
            selectionColor={colors.tint}
            placeholder="0"
            placeholderTextColor={colors.placeholder}
            accessibilityLabel={t('balances.settle.amount')}
            style={[styles.amountInput, amountError ? styles.amountInvalid : null]}
            selectTextOnFocus
          />
        </View>
        {amountError ? (
          <Text variant="footnote" color="destructive" style={styles.error}>
            {amountError}
          </Text>
        ) : null}
      </Section>
      {children}

      <Section>
        <PaymentDate value={date} onChange={onDateChange} />
      </Section>
    </View>
  );
};

const styles = StyleSheet.create({
  hero: {
    alignItems: 'center',
    gap: spacing[2],
    paddingHorizontal: spacing[4],
    paddingTop: spacing[2],
    paddingBottom: spacing[4],
  },
  avatars: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
    marginBottom: spacing[1],
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingHorizontal: layout.rowPadding,
    paddingVertical: spacing[3],
  },
  amountSection: { marginBottom: spacing[4] },
  currency: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1],
    minHeight: 36,
    paddingHorizontal: spacing[3],
    borderRadius: radii.full,
    backgroundColor: colors.fill,
  },
  pressed: { opacity: 0.6 },
  error: { paddingHorizontal: layout.rowPadding, paddingVertical: spacing[2] },
  amountInput: {
    ...typography.largeTitle,
    lineHeight: undefined,
    flex: 1,
    paddingVertical: spacing[1],
    color: colors.label,
    fontWeight: fontWeights.bold,
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
  },
  amountInvalid: {
    color: colors.destructive,
  },
});
