import React from 'react';
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';

import { Icon, type IconName, Text } from '@/components/ui';
import { colors, radii, spacing } from '@/theme/tokens';

export interface NoteBoxProps {
  icon: IconName;
  title?: string | null;
  body: string;
  /** Colours the icon only; the words say what is wrong. */
  alert?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** The mockups' info box: an icon, an optional bold line and an explanation. */
export const NoteBox: React.FC<NoteBoxProps> = ({ icon, title, body, alert, style }) => (
  <View
    accessible
    accessibilityLabel={title ? `${title}. ${body}` : body}
    style={[styles.box, style]}
  >
    <Icon name={icon} size={22} color={alert ? colors.destructive : colors.label} />
    <View style={styles.text}>
      {title ? (
        <Text variant="subheadline" weight="bold">
          {title}
        </Text>
      ) : null}
      <Text variant="subheadline">{body}</Text>
    </View>
  </View>
);

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    gap: spacing[3],
    padding: spacing[4],
    borderRadius: radii.lg,
    borderCurve: 'continuous',
    backgroundColor: colors.fill,
  },
  text: {
    flex: 1,
    gap: 2,
  },
});
