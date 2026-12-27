import React, { useCallback, useRef, useState } from 'react';
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  StyleSheet,
} from 'react-native';

import { androidRadii } from '@/theme/shapes';
import { colors, spacing } from '@/theme/tokens';

import { fabExtended } from './fabExtended';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export interface FabProps {
  icon: IconName;
  label: string;
  onPress: () => void;
  /** Looks off. It can still be pressed, so `onPress` can say why. */
  disabled?: boolean;
  /** Extended with its label (default), or the round button while a list scrolls down. */
  extended?: boolean;
}

/** The list's `onScroll` and whether the FAB is extended (B1 call 1). */
export const useFabScroll = () => {
  const state = useRef({ y: 0, extended: true });
  const [extended, setExtended] = useState(true);
  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = fabExtended(state.current, event.nativeEvent.contentOffset.y);
    state.current = next;
    setExtended(next.extended);
  }, []);
  return { extended, onScroll };
};

/**
 * Material 3 extended floating action button, bottom right. Android's place for a screen's primary
 * action; iOS puts that action in the navigation bar instead (see `AddExpenseAction`). Render it as
 * the last child of the screen's root view.
 */
export const Fab: React.FC<FabProps> = ({ icon, label, onPress, disabled, extended = true }) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={label}
    accessibilityState={{ disabled: !!disabled }}
    onPress={onPress}
    android_ripple={{ color: colors.highlight, foreground: true }}
    style={[styles.fab, extended ? null : styles.round, disabled ? styles.disabled : null]}
  >
    <Icon name={icon} size={24} color={colors.onTint} />
    {extended ? (
      <Text variant="headline" style={{ color: colors.onTint }}>
        {label}
      </Text>
    ) : null}
  </Pressable>
);

const styles = StyleSheet.create({
  // No shadow: Android draws it through a see-through button
  disabled: { opacity: 0.35, elevation: 0, shadowOpacity: 0 },
  round: { width: 56, paddingHorizontal: 0, justifyContent: 'center' },
  fab: {
    position: 'absolute',
    right: spacing[4],
    bottom: spacing[4],
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingHorizontal: spacing[4],
    borderRadius: androidRadii.fab,
    overflow: 'hidden',
    backgroundColor: colors.tintFill,
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
});
