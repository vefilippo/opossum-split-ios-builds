import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { formatMoney } from '@/lib/money';
import { type MoneyWordKind, moneyWord } from '@/lib/moneyWords';
import { type TypographyVariant } from '@/theme/tokens';
import { moneyDirection } from '~/utils/appMoney';

import { Text } from './Text';

export interface MoneyWithWordProps {
  /** Integer cents from your side: positive when you're owed. */
  cents: number;
  currency: string;
  kind: MoneyWordKind;
  /** The one other person involved, for "Luca owes you". */
  name?: string;
  /** `stacked`: the word under the amount, right-aligned; `inline`: after it. */
  layout?: 'inline' | 'stacked';
  align?: 'left' | 'right';
  variant?: TypographyVariant;
}

/**
 * An amount with its sign and the word that says who owes whom, coloured owed/owe as the
 * website's Money component. A settled amount is muted with "settled".
 */
export const MoneyWithWord: React.FC<MoneyWithWordProps> = ({
  cents,
  currency,
  kind,
  name,
  layout = 'stacked',
  align = 'right',
  variant = 'headline',
}) => {
  const { t } = useTranslation();
  const direction = moneyDirection(cents);
  const color =
    'owed' === direction ? 'positive' : 'owe' === direction ? 'negative' : 'secondaryLabel';
  const sign = 'owed' === direction ? '+' : 'owe' === direction ? '−' : '';
  const amount = `${sign}${formatMoney(Math.abs(cents), currency)}`;
  const word = moneyWord(cents, kind, name);
  const wordText = String(t(word.key as never, word.values as never));

  if ('inline' === layout) {
    return (
      <Text variant={variant} tabular color={color} accessibilityLabel={`${amount} ${wordText}`}>
        {amount}
        <Text variant="footnote" color={color}>{` ${wordText}`}</Text>
      </Text>
    );
  }
  return (
    <View
      style={[styles.stack, 'right' === align ? styles.right : styles.left]}
      accessible
      accessibilityLabel={`${amount} ${wordText}`}
    >
      {/* Never cut: with large text it wraps */}
      <Text variant={variant} tabular color={color} align={align}>
        {amount}
      </Text>
      <Text variant="caption1" color={color} numberOfLines={1}>
        {wordText}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  stack: { gap: 2 },
  right: { alignItems: 'flex-end' },
  left: { alignItems: 'flex-start' },
});
