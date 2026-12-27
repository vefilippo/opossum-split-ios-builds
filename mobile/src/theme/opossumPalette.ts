/**
 * The Opossum palette for Android and iPhone, light and dark: the approved mockups' colours, from
 * the brand tokens. Never the wallpaper's colours.
 * Pink (nose-pink) only fills: the navigation pill and, in dark mode, filled buttons; never text
 * on light surfaces, amounts, errors or destructive actions. Kept free of React Native imports so
 * it can be tested.
 */

/** The selected navigation item's pill (call 2), in both schemes. */
export const NAV_INDICATOR = '#E8738F';

const LIGHT = {
  background: '#FBF4E9',
  surface: '#FFFCF7',
  surface2: '#F3E8DA',
  border: '#E2D3C3',
  borderStrong: '#857A73',
  text: '#3B1F3A',
  muted: '#6E5A68',
  primary: '#3B1F3A',
  onPrimary: '#FBF4E9',
  link: '#7A2E6E',
  owed: '#1E7048',
  owe: '#B23A00',
  scrim: 'rgba(29, 15, 29, 0.42)',
};

const DARK: typeof LIGHT = {
  background: '#1D0F1D',
  surface: '#2A172A',
  surface2: '#3B1F3A',
  border: '#55354F',
  borderStrong: '#8E7A88',
  text: '#FBF4E9',
  muted: '#C4B2BD',
  primary: '#E8738F',
  onPrimary: '#1D0F1D',
  link: '#E2B6DC',
  owed: '#6FD6A0',
  owe: '#FF8F4D',
  scrim: 'rgba(0, 0, 0, 0.55)',
};

/** Every colour role of `tokens.ts`, in the Opossum palette. */
export const opossumColors = (dark: boolean) => {
  const p = dark ? DARK : LIGHT;
  return {
    background: p.background,
    secondaryBackground: p.surface,
    groupedBackground: p.background,
    secondaryGroupedBackground: p.surface,
    tertiaryGroupedBackground: p.surface2,
    label: p.text,
    secondaryLabel: p.muted,
    tertiaryLabel: p.borderStrong,
    placeholder: p.muted,
    separator: p.border,
    fill: p.surface2,
    secondaryFill: p.surface2,
    tertiaryFill: p.surface2,
    highlight: p.surface2,
    tint: p.link,
    tintFill: p.primary,
    tintStrong: p.link,
    onTint: p.onPrimary,
    positive: p.owed,
    negative: p.owe,
    destructive: p.owe,
    overlay: p.scrim,
    white: '#ffffff',
    black: '#000000',
  };
};

/**
 * iPhone: the fill of prominent bar buttons ("+", ✓) and of the square icons in Account. iOS draws
 * white on them whatever we ask, and white isn't readable on nose-pink, so dark mode uses rose.
 */
export const IOS_BAR_FILL = { light: LIGHT.primary, dark: '#B0355A' };

/** iPhone: the selected tab, pink enough to stand out from the plum of the others. */
export const IOS_TAB_TINT = { light: '#B0355A', dark: '#E8738F' };

/** The icon colour on the navigation pill: plum on pink (light), night on pink (dark). */
export const navIndicatorIcon = (dark: boolean) => (dark ? DARK.background : LIGHT.text);
