import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { CategoryIcon, EXPENSE_ICON_SIZE } from '@/components/expense';
import { Icon, ListRow, Text, icons } from '@/components/ui';
import { type OutboxItem, type OutboxState } from '@/lib/offline/types';
import { type ColorName, colors, radii, spacing } from '@/theme/tokens';

import { STATE_ICONS } from './offlineIcons';
import { waitingAmount, waitingLabel, waitingText } from './waitingText';

const STATE_COLORS: Record<OutboxState, ColorName> = {
  waiting: 'secondaryLabel',
  sending: 'label',
  unconfirmed: 'secondaryLabel',
  refused: 'destructive',
};

export interface WaitingItemRowProps {
  item: OutboxItem;
  /** Off on the group's or friend's own page. */
  showGroup: boolean;
  onPress: () => void;
}

/**
 * An expense or payment still on this phone. An outlined tile and a neutral amount without a sign
 * set it apart from the saved expenses, since it isn't in the balances yet.
 */
export const WaitingItemRow: React.FC<WaitingItemRowProps> = ({ item, showGroup, onPress }) => {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { title, details, state, reason } = waitingText(item, t, lang, { showGroup });
  const stateColor = STATE_COLORS[item.state];

  return (
    <ListRow
      onPress={onPress}
      accessibilityLabel={waitingLabel(item, t, lang, { showGroup })}
      left={
        <View style={styles.tile}>
          {'payment' === item.kind ? (
            <Icon name={icons.settle} size={17} weight="semibold" />
          ) : (
            <CategoryIcon category={item.summary.category} size={19} />
          )}
        </View>
      }
      title={
        <Text weight="semibold" numberOfLines={2}>
          {title}
        </Text>
      }
      subtitle={
        <>
          <Text variant="subheadline" color="secondaryLabel">
            {details}
          </Text>
          {reason ? (
            <Text variant="subheadline" color="destructive">
              {reason}
            </Text>
          ) : null}
        </>
      }
      right={
        <View style={styles.trailing}>
          {/* With very large text the amount shrinks to fit: it is never cut off */}
          <Text
            weight="bold"
            color="secondaryLabel"
            align="right"
            tabular
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {waitingAmount(item, lang)}
          </Text>
          <View style={styles.state}>
            <Icon name={STATE_ICONS[item.state]} size={14} color={colors[stateColor]} />
            <Text variant="caption1" weight="bold" color={stateColor} style={styles.stateText}>
              {state}
            </Text>
          </View>
        </View>
      }
    />
  );
};

const styles = StyleSheet.create({
  tile: {
    width: EXPENSE_ICON_SIZE,
    height: EXPENSE_ICON_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.md,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    borderColor: colors.tertiaryLabel,
  },
  trailing: {
    flexShrink: 0,
    maxWidth: '45%',
    alignItems: 'flex-end',
    gap: spacing[1],
  },
  state: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1],
  },
  // Wraps beside its icon when it doesn't fit
  stateText: {
    flexShrink: 1,
  },
});
