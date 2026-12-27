/**
 * The Android navigation bar's colours (B1 call 2): plum (night in dark) icon on the nose-pink pill,
 * the pink indicator and ripple. The selected tab's name is plain text colour: the icon colour on
 * the dark bar made it unreadable in dark mode (owner, 2026-12-16).
 */
type NavColors = { icon: string; indicator: string; ripple: string };

export const androidTabColors = (nav: NavColors, label: string) => ({
  iconColor: { selected: nav.icon },
  labelStyle: { selected: { color: label } },
  indicatorColor: nav.indicator,
  rippleColor: nav.ripple,
  // The What's new dot on Profilo: nose-pink, the accent (calls 2, E), not Material's red
  badgeBackgroundColor: nav.indicator,
});
