import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FullWindowOverlay } from 'react-native-screens';
import { create } from 'zustand';

import { haptics } from '@/lib/haptics';
import { colors, spacing } from '@/theme/tokens';

import { Icon, icons } from './Icon';
import { Text } from './Text';

type ToastType = 'success' | 'error' | 'info';

/** One thing to do from the message, e.g. "View". It closes the message. */
export interface ToastAction {
  label: string;
  onPress: () => void;
}

interface ToastMessage {
  id: number;
  type: ToastType;
  message: string;
  action?: ToastAction;
}

const useToastStore = create<{ current: ToastMessage | null }>()(() => ({ current: null }));

let nextId = 0;
const show = (type: ToastType, message: string, action?: ToastAction) => {
  nextId += 1;
  useToastStore.setState({ current: { id: nextId, type, message, action } });
};

/**
 * Shows a short message at the top of the screen, above modals and sheets. `success` and `error`
 * also play the matching haptic, so don't add another.
 */
export const toast = {
  success: (message: string) => {
    haptics.success();
    show('success', message);
  },
  error: (message: string) => {
    haptics.error();
    show('error', message);
  },
  info: (message: string, action?: ToastAction) => show('info', message, action),
  dismiss: () => useToastStore.setState({ current: null }),
};

const ICONS = { success: icons.success, error: icons.error, info: icons.info } as const;
const ICON_COLORS = {
  success: colors.positive,
  error: colors.destructive,
  info: colors.tint,
} as const;
const DURATION_MS = 3500;
/** Long enough to read the message and reach its button. */
const DURATION_WITH_ACTION_MS = 6000;
const useGlass = isLiquidGlassAvailable();

/**
 * iOS presents modals above the app's root view. A full window overlay mounted when the toast
 * shows goes above them, and lets touches through around the toast.
 */
const Overlay = 'ios' === Platform.OS ? FullWindowOverlay : React.Fragment;

/** Render once at the root of the app. `Sheet` renders its own on Android. */
export const Toaster: React.FC = () => {
  const current = useToastStore((state) => state.current);
  const insets = useSafeAreaInsets();
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!current) {
      return;
    }

    progress.setValue(0);
    Animated.spring(progress, { toValue: 1, useNativeDriver: true }).start();

    let isShown = true;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const hideAfter = (duration: number) => {
      if (!isShown) {
        return;
      }
      timeout = setTimeout(() => {
        Animated.timing(progress, { toValue: 0, duration: 200, useNativeDriver: true }).start(() =>
          useToastStore.setState((state) =>
            state.current?.id === current.id ? { current: null } : state,
          ),
        );
      }, duration);
    };
    if (current.action) {
      // Longer for people who asked Android for more time to act
      AccessibilityInfo.getRecommendedTimeoutMillis(DURATION_WITH_ACTION_MS).then(hideAfter, () =>
        hideAfter(DURATION_WITH_ACTION_MS),
      );
    } else {
      hideAfter(DURATION_MS);
    }

    return () => {
      isShown = false;
      clearTimeout(timeout);
    };
  }, [current, progress]);

  if (!current) {
    return null;
  }

  const content = (
    <>
      <Icon name={ICONS[current.type]} size={20} color={ICON_COLORS[current.type]} />
      <Text variant="subheadline" weight="semibold" style={styles.message}>
        {current.message}
      </Text>
      {current.action ? (
        <Pressable
          onPress={() => {
            toast.dismiss();
            current.action?.onPress();
          }}
          // 48dp with the line of text
          hitSlop={14}
          accessibilityRole="button"
        >
          <Text variant="subheadline" weight="bold" color="tint">
            {current.action.label}
          </Text>
        </Pressable>
      ) : null}
    </>
  );

  return (
    <Overlay>
      <Animated.View
        pointerEvents="box-none"
        style={[
          styles.container,
          {
            top: insets.top + spacing[1],
            left: insets.left + spacing[4],
            right: insets.right + spacing[4],
            opacity: progress,
            transform: [
              { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] }) },
            ],
          },
        ]}
      >
        {/* With a button inside, the whole isn't one element, or a screen reader couldn't reach it */}
        <Pressable
          onPress={toast.dismiss}
          accessible={!current.action}
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
        >
          {useGlass ? (
            <GlassView glassEffectStyle="regular" isInteractive style={styles.toast}>
              {content}
            </GlassView>
          ) : (
            <View style={[styles.toast, styles.solid]}>{content}</View>
          )}
        </Pressable>
      </Animated.View>
    </Overlay>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    alignItems: 'center',
    zIndex: 1000,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    maxWidth: 480,
    minHeight: 48,
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[5],
    borderRadius: 9999,
  },
  solid: {
    backgroundColor: colors.secondaryGroupedBackground,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  message: {
    flexShrink: 1,
  },
});
