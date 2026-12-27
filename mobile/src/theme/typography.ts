/**
 * Which font family a text style uses. Android and iPhone: the brand fonts, Bricolage Grotesque for
 * titles and big totals (600/800) and Figtree for everything else. Custom fonts get no synthetic
 * weights, so each weight is its own family. iOS menus, calendars and the tab bar stay Apple's.
 * Pure, so it can be tested.
 */
export type FontRole = 'display' | 'body';

const DISPLAY_VARIANTS = new Set(['largeTitle', 'title1', 'title2', 'title3']);

export const roleOf = (variant: string): FontRole =>
  DISPLAY_VARIANTS.has(variant) ? 'display' : 'body';

const FIGTREE: Record<number, string> = {
  400: 'Figtree_400Regular',
  500: 'Figtree_500Medium',
  600: 'Figtree_600SemiBold',
  700: 'Figtree_700Bold',
};

export const fontFamilyFor = (
  role: FontRole,
  weight: number,
  platform: string,
): string | undefined => {
  if ('android' !== platform && 'ios' !== platform) {
    return undefined;
  }
  if ('display' === role) {
    return 700 <= weight ? 'BricolageGrotesque_800ExtraBold' : 'BricolageGrotesque_600SemiBold';
  }
  const snapped = Math.min(700, Math.max(400, Math.round(weight / 100) * 100));
  return FIGTREE[snapped];
};
