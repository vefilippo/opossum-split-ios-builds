import React from 'react';
import { StyleSheet, View, useColorScheme } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { colors, spacing } from '@/theme/tokens';

import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { MASCOT_WAITING_DARK, MASCOT_WAITING_LIGHT } from './mascotWaiting';
import { Text } from './Text';

export interface EmptyStateProps {
  /** An `icons.*` entry. */
  icon?: IconName;
  /** The waiting opossum instead of the icon: empty Balances and Activity only (call 19). */
  mascot?: boolean;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  /** A second, quieter action under the first ("Create a group"). */
  secondaryLabel?: string;
  onSecondary?: () => void;
}

/** Like SwiftUI's ContentUnavailableView: a large symbol, a title, a line of help, an action. */
export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  mascot,
  title,
  description,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondary,
}) => {
  const colorScheme = useColorScheme();
  return (
    <View style={styles.container}>
      {mascot ? (
        // Decorative: the title says what's going on
        <View
          style={styles.icon}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <SvgXml
            xml={'dark' === colorScheme ? MASCOT_WAITING_DARK : MASCOT_WAITING_LIGHT}
            width={140}
            height={140}
          />
        </View>
      ) : icon ? (
        <Icon name={icon} size={48} color={colors.secondaryLabel} style={styles.icon} />
      ) : null}
      <Text variant="title2" align="center">
        {title}
      </Text>
      {description ? (
        <Text variant="callout" color="secondaryLabel" align="center">
          {description}
        </Text>
      ) : null}
      {actionLabel && onAction ? (
        <Button title={actionLabel} variant="tinted" onPress={onAction} style={styles.action} />
      ) : null}
      {secondaryLabel && onSecondary ? (
        <Button title={secondaryLabel} variant="plain" onPress={onSecondary} />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[2],
    paddingHorizontal: spacing[8],
    paddingVertical: spacing[12],
  },
  icon: {
    marginBottom: spacing[2],
  },
  action: {
    marginTop: spacing[3],
  },
});
