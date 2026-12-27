import React from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { Card, Icon, ListRow, Text, icons } from '@/components/ui';
import { barFill, colors, layout, radii, spacing } from '@/theme/tokens';

import { STATE_ICONS } from './offlineIcons';
import { type WaitingCounts, summaryText } from './waitingText';

const isIOS = 'ios' === Platform.OS;
const TILE_SIZE = isIOS ? 34 : 40;

export interface WaitingSummaryRowProps extends WaitingCounts {
  onPress: () => void;
}

/** On Balances: how many items wait, or how many need fixing. Opens the waiting list. */
export const WaitingSummaryRow: React.FC<WaitingSummaryRowProps> = ({ onPress, ...counts }) => {
  const { t } = useTranslation();
  const text = summaryText(counts, t);
  if (!text) {
    return null;
  }
  const toFix = 0 < counts.refused;

  return (
    <Card flush style={[styles.card, toFix ? styles.toFix : null]}>
      <ListRow
        onPress={onPress}
        accessibilityLabel={`${text.title}. ${text.body}`}
        left={
          <View style={[styles.tile, isIOS && !toFix ? styles.filledTile : null]}>
            <Icon
              name={toFix ? STATE_ICONS.refused : STATE_ICONS.waiting}
              color={toFix ? colors.destructive : isIOS ? colors.white : colors.label}
            />
          </View>
        }
        title={<Text weight="bold">{text.title}</Text>}
        subtitle={
          <Text variant="footnote" color="secondaryLabel">
            {text.body}
          </Text>
        }
        accessory="chevron"
        right={isIOS ? undefined : <Icon name={icons.chevronRight} />}
      />
    </Card>
  );
};

const styles = StyleSheet.create({
  card: {
    marginHorizontal: layout.sectionMargin,
    marginBottom: spacing[3],
  },
  toFix: {
    borderWidth: 1,
    borderColor: colors.destructive,
  },
  tile: {
    width: TILE_SIZE,
    height: TILE_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.md,
    borderCurve: 'continuous',
    backgroundColor: colors.tertiaryFill,
  },
  filledTile: {
    backgroundColor: barFill,
  },
});
