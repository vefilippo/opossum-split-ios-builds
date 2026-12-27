import {
  Appearance,
  type ColorValue,
  DynamicColorIOS,
  Platform,
  type TextStyle,
} from 'react-native';

import {
  IOS_BAR_FILL,
  IOS_TAB_TINT,
  NAV_INDICATOR,
  navIndicatorIcon,
  opossumColors,
} from './opossumPalette';
import * as SecureStore from 'expo-secure-store';

import { androidRadii } from './shapes';
import {
  THEME_STORAGE_KEY,
  nativeSchemeFor,
  parseThemeSetting,
  resolveTheme,
} from './themePreference';
import { PRESSED_STATE_LAYER_OPACITY, withOpacity } from './palette';

/**
 * Semantic colors, from the Opossum palette. On iOS they follow light/dark mode by themselves; on
 * Android they are resolved for the scheme the app launched in.
 *
 * Never use raw hex values in screens: pick the role (`label`, `secondaryLabel`, `separator`, …).
 */
type ColorRole =
  /** Plain lists and full-screen content. */
  | 'background'
  /** Tiles and cards on a plain `background`. */
  | 'secondaryBackground'
  /** Behind inset-grouped sections (forms, settings, detail screens). */
  | 'groupedBackground'
  /** Cells inside an inset-grouped section, cards. */
  | 'secondaryGroupedBackground'
  /** Something inside a grouped cell (e.g. a field on a card). */
  | 'tertiaryGroupedBackground'
  /** Primary text. */
  | 'label'
  /** Subtitles, captions, values in rows. */
  | 'secondaryLabel'
  /** Disabled text, chevrons, timestamps of low importance. */
  | 'tertiaryLabel'
  | 'placeholder'
  /** Hairlines between rows. */
  | 'separator'
  /** Thin fills behind controls: search fields, gray buttons, skeletons. */
  | 'fill'
  | 'secondaryFill'
  | 'tertiaryFill'
  /** Row highlight while pressed (iOS). */
  | 'highlight'
  /** Brand accent for text and icons: links, plain buttons, selection, active tab. */
  | 'tint'
  /** Brand accent behind `onTint`: filled buttons, prominent header buttons, the FAB. */
  | 'tintFill'
  /** Tint text on a tint wash (tinted buttons). */
  | 'tintStrong'
  /** Text and icons on `tintFill`. */
  | 'onTint'
  /** Money you get back. */
  | 'positive'
  /** Money you owe. */
  | 'negative'
  /** Delete, errors. */
  | 'destructive'
  /** Dims content behind custom overlays. */
  | 'overlay'
  /** Fixed colors for things that never change with the scheme (e.g. text on avatar colors). */
  | 'white'
  | 'black';

export type ColorName = ColorRole;
export type Colors = Record<ColorRole, ColorValue>;

/** iOS: the Opossum palette too, as colors that follow light and dark by themselves. */
const iosColors = (): Colors => {
  const light = opossumColors(false);
  const dark = opossumColors(true);
  return Object.fromEntries(
    (Object.keys(light) as ColorRole[]).map((role) => [
      role,
      DynamicColorIOS({ light: light[role], dark: dark[role] }),
    ]),
  ) as Colors;
};

/** Android: the Opossum palette, never the wallpaper's colours (no Material You). */
const androidColors = (dark: boolean): Colors => opossumColors(dark);

/**
 * The Account theme setting (light / dark / the phone's), read synchronously. Android builds its
 * colours for it, so a change applies at the next launch; iOS applies a change at once.
 */
const readThemeSetting = () => {
  if ('web' === Platform.OS) {
    return 'system' as const;
  }
  try {
    return parseThemeSetting(SecureStore.getItem(THEME_STORAGE_KEY));
  } catch {
    return 'system' as const;
  }
};

const themeSetting = readThemeSetting();
// "Same as the phone" after an explicit choice: hand the scheme back to the phone first, since
// Android keeps an explicit light/dark for the whole process
if ('android' === Platform.OS && 'system' === themeSetting) {
  Appearance.setColorScheme(nativeSchemeFor('system'));
}
const isDark = 'dark' === resolveTheme(themeSetting, 'dark' === Appearance.getColorScheme());

/**
 * iOS colors update live. Android and web resolve for the scheme at launch: Android keeps the
 * activity across a dark-mode switch, so styles made with StyleSheet.create keep their colors
 * until the next launch. Android pins the app to that scheme, so the status bar, native views and
 * `useColorScheme` don't switch on their own and leave light text on a light screen.
 */
if ('android' === Platform.OS) {
  Appearance.setColorScheme(isDark ? 'dark' : 'light');
}

if ('ios' === Platform.OS && 'system' !== themeSetting) {
  Appearance.setColorScheme(themeSetting);
}

export const colors: Colors = Platform.select({
  // Functions, so only this platform's colors are built: DynamicColorIOS throws off iOS.
  ios: () => iosColors(),
  android: () => androidColors(isDark),
  default: () => opossumColors(isDark) as Colors,
})();

/** Prominent bar buttons ("+", ✓): on iOS a fill that carries white, elsewhere the usual one. */
export const barFill: ColorValue = Platform.select({
  ios: () => DynamicColorIOS(IOS_BAR_FILL),
  default: () => colors.tintFill,
})();

/** The selected tab on iOS. */
export const tabTint: ColorValue = Platform.select({
  ios: () => DynamicColorIOS(IOS_TAB_TINT),
  default: () => colors.tint,
})();

const androidBrand = { tint: opossumColors(isDark).tintFill };

/**
 * The Material navigation bar (the Android tab bar), in the brand palette like the rest of the
 * tint: the selected tab is `tint` on the brand's secondary container, and a press is a 10% tint
 * state layer. The defaults would put the tint on the wallpaper's container (another hue) and
 * ripple with opaque `primary`, which covers the icon.
 */
export const navigationBarColors = {
  indicator: NAV_INDICATOR,
  icon: navIndicatorIcon(isDark),
  ripple: withOpacity(androidBrand.tint, PRESSED_STATE_LAYER_OPACITY),
} as const;

/** Names for the squares behind row icons (`SettingsIcon`). */
export type TileColor =
  'red' | 'orange' | 'yellow' | 'green' | 'teal' | 'blue' | 'indigo' | 'purple' | 'gray' | 'black';

/** iOS: one Opossum fill behind every icon, so none looks like money or an alert. */
export const tileColors: Record<TileColor, ColorValue> = Platform.select({
  ios: () => ({
    red: barFill,
    orange: barFill,
    yellow: barFill,
    green: barFill,
    teal: barFill,
    blue: barFill,
    indigo: barFill,
    purple: barFill,
    gray: barFill,
    black: barFill,
  }),
  default: () => ({
    red: '#ff3b30',
    orange: '#ff9500',
    yellow: '#ffcc00',
    green: '#34c759',
    teal: '#30b0c7',
    blue: '#007aff',
    indigo: '#5856d6',
    purple: '#af52de',
    gray: '#8e8e93',
    black: '#000000',
  }),
})();

/** 4pt spacing scale: `spacing[4]` is 16, the standard margin. */
export const spacing = {
  0: 0,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
} as const;

const iosVersion = 'ios' === Platform.OS ? parseInt(String(Platform.Version), 10) : 0;
/** iOS 26+ (Liquid Glass) uses rounder corners for grouped sections and controls. */
export const isLiquidGlassEra = 26 <= iosVersion;

export const radii = {
  sm: 6,
  md: 10,
  lg: 14,
  /** Inset-grouped sections and cards (Android: the mockups' 20 dp cards). */
  section: Platform.select({ ios: isLiquidGlassEra ? 26 : 10, default: androidRadii.card }),
  /** Outlined text fields on Android. */
  field: androidRadii.field,
  full: 9999,
} as const;

/** Layout constants shared by rows and sections. */
export const layout = {
  /** Space between the screen edge and an inset-grouped section. */
  sectionMargin: spacing[4],
  /** Leading/trailing padding inside rows. */
  rowPadding: spacing[4],
  /** Minimum row height: 44pt on iOS, 56dp on Android. */
  rowMinHeight: Platform.select({ ios: 44, default: 56 }),
  /** Standard avatar size in list rows. */
  rowAvatar: 40,
} as const;

/** Font weights; `typography.ts` turns them into the brand fonts' families. */
export const fontWeights = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
} as const satisfies Record<string, TextStyle['fontWeight']>;

type TypeStyle = Pick<TextStyle, 'fontSize' | 'lineHeight' | 'fontWeight' | 'letterSpacing'>;

const style = (ios: TypeStyle, android: TypeStyle): TypeStyle =>
  Platform.select({ ios, android, default: ios });

/**
 * The iOS text styles (Apple HIG, default Dynamic Type size), mapped to the closest Material 3 type
 * roles on Android. `Text` scales them with Dynamic Type through `dynamicTypeRamp`.
 */
export const typography = {
  largeTitle: style(
    { fontSize: 34, lineHeight: 41, fontWeight: '700' },
    { fontSize: 32, lineHeight: 40 },
  ),
  title1: style(
    { fontSize: 28, lineHeight: 34, fontWeight: '700' },
    { fontSize: 28, lineHeight: 36 },
  ),
  title2: style(
    { fontSize: 22, lineHeight: 28, fontWeight: '700' },
    { fontSize: 24, lineHeight: 32 },
  ),
  title3: style(
    { fontSize: 20, lineHeight: 25, fontWeight: '600' },
    { fontSize: 22, lineHeight: 28 },
  ),
  headline: style(
    { fontSize: 17, lineHeight: 22, fontWeight: '600' },
    { fontSize: 16, lineHeight: 24, fontWeight: '500', letterSpacing: 0.15 },
  ),
  body: style(
    { fontSize: 17, lineHeight: 22 },
    { fontSize: 16, lineHeight: 24, letterSpacing: 0.5 },
  ),
  callout: style({ fontSize: 16, lineHeight: 21 }, { fontSize: 16, lineHeight: 24 }),
  subheadline: style(
    { fontSize: 15, lineHeight: 20 },
    { fontSize: 14, lineHeight: 20, letterSpacing: 0.25 },
  ),
  footnote: style({ fontSize: 13, lineHeight: 18 }, { fontSize: 12, lineHeight: 16 }),
  caption1: style(
    { fontSize: 12, lineHeight: 16 },
    { fontSize: 12, lineHeight: 16, letterSpacing: 0.4 },
  ),
  caption2: style(
    { fontSize: 11, lineHeight: 13 },
    { fontSize: 11, lineHeight: 16, fontWeight: '500', letterSpacing: 0.5 },
  ),
} as const satisfies Record<string, TypeStyle>;

export type TypographyVariant = keyof typeof typography;

/** The Dynamic Type ramp for each variant (iOS scales each text style by its own curve). */
export const dynamicTypeRamps = {
  largeTitle: 'largeTitle',
  title1: 'title1',
  title2: 'title2',
  title3: 'title3',
  headline: 'headline',
  body: 'body',
  callout: 'callout',
  subheadline: 'subheadline',
  footnote: 'footnote',
  caption1: 'caption1',
  caption2: 'caption2',
} as const satisfies Record<TypographyVariant, string>;

/** Default text color per variant: small print is secondary, the rest is `label`. */
export const variantColors: Record<TypographyVariant, ColorName> = {
  largeTitle: 'label',
  title1: 'label',
  title2: 'label',
  title3: 'label',
  headline: 'label',
  body: 'label',
  callout: 'label',
  subheadline: 'label',
  footnote: 'secondaryLabel',
  caption1: 'secondaryLabel',
  caption2: 'secondaryLabel',
};

export const theme = { colors, spacing, radii, layout, fontWeights, typography } as const;
