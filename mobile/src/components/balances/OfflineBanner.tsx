import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, useColorScheme } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { Text } from '@/components/ui';
import {
  MASCOT_PLAYING_DEAD_LIGHT,
  MASCOT_PLAYING_DEAD_ON_DARK,
} from '@/components/ui/mascotPlayingDead';
import { useIsOffline } from '@/lib/offline/useUpdatedAt';
import { colors, radii, spacing } from '@/theme/tokens';

const MASCOT_WIDTH = 92;
// The brand file's viewBox is 1080 × 460
const MASCOT_HEIGHT = Math.round((MASCOT_WIDTH * 460) / 1080);

/**
 * No connection (B1 balances offline state, B3c): the playing-dead opossum and the brand's offline
 * line, plum in light mode and cream in dark. Gone as soon as the phone is back online. The only
 * mascot offline: the empty states leave out theirs (phase C, call 5).
 */
export const OfflineBanner = () => {
  const { t } = useTranslation();
  const offline = useIsOffline();
  const dark = 'dark' === useColorScheme();

  if (!offline) {
    return null;
  }

  return (
    <View style={styles.banner} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <SvgXml
        // The banner is plum in light mode (the on-dark drawing) and cream in dark mode
        xml={dark ? MASCOT_PLAYING_DEAD_LIGHT : MASCOT_PLAYING_DEAD_ON_DARK}
        width={MASCOT_WIDTH}
        height={MASCOT_HEIGHT}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
      <Text variant="subheadline" weight="bold" style={styles.text}>
        {t('droid.offline_title')}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    backgroundColor: colors.label,
    borderRadius: radii.section,
    paddingVertical: spacing[3],
    paddingLeft: spacing[2],
    paddingRight: spacing[4],
    marginHorizontal: spacing[4],
    marginBottom: spacing[3],
  },
  text: { flex: 1, color: colors.background },
});
