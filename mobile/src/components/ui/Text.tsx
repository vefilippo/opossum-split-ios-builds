import React from 'react';
import { Platform, Text as RNText, type TextProps as RNTextProps, StyleSheet } from 'react-native';

import {
  type ColorName,
  type TypographyVariant,
  colors,
  dynamicTypeRamps,
  fontWeights,
  typography,
  variantColors,
} from '@/theme/tokens';
import { fontFamilyFor, roleOf } from '@/theme/typography';

/**
 * Android: the brand font family for this style and weight, with `fontWeight` cleared (a custom
 * font's weights are separate families). Elsewhere: just the weight.
 */
const fontStyle = (variant: TypographyVariant, weight?: keyof typeof fontWeights) => {
  const numeric = Number(
    (weight ? fontWeights[weight] : undefined) ?? typography[variant].fontWeight ?? 400,
  );
  const fontFamily = fontFamilyFor(roleOf(variant), numeric, Platform.OS);
  if (fontFamily) {
    return { fontFamily, fontWeight: undefined };
  }
  return weight ? { fontWeight: fontWeights[weight] } : null;
};

export interface TextProps extends RNTextProps {
  /** An iOS text style (`body` by default). Scales with Dynamic Type. */
  variant?: TypographyVariant;
  /** Defaults to `label`, or `secondaryLabel` for footnote and captions. */
  color?: ColorName;
  weight?: keyof typeof fontWeights;
  align?: 'left' | 'center' | 'right';
  /** Fixed-width digits, for amounts that line up or change. */
  tabular?: boolean;
}

export const Text: React.FC<TextProps> = ({
  variant = 'body',
  color,
  weight,
  align,
  tabular,
  style,
  ...props
}) => (
  <RNText
    dynamicTypeRamp={dynamicTypeRamps[variant]}
    style={[
      typography[variant],
      { color: colors[color ?? variantColors[variant]] },
      fontStyle(variant, weight),
      align ? { textAlign: align } : null,
      tabular ? styles.tabular : null,
      StyleSheet.flatten(style),
    ]}
    {...props}
  />
);

const styles = StyleSheet.create({
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
