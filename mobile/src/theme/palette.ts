/** Opacity of the tint wash behind a tinted button's label. */
export const TINT_WASH_OPACITY = 0.12;

/** Material 3 pressed state layer opacity (ripples). */
export const PRESSED_STATE_LAYER_OPACITY = 0.1;

/** `#rrggbb` at `opacity`, as `#rrggbbaa`. */
export const withOpacity = (hex: string, opacity: number) =>
  `${hex}${Math.round(opacity * 255)
    .toString(16)
    .padStart(2, '0')}`;

const channel = (value: number) => {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

const toRgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as const;
};

const luminance = (hex: string) => {
  const [r, g, b] = toRgb(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};

/** `color` at `alpha` over `background`, like a tinted button's 15% fill. */
export const blend = (color: string, background: string, alpha: number) => {
  const top = toRgb(color);
  const bottom = toRgb(background);
  return `#${top
    .map((c, i) => Math.round(c * alpha + (bottom[i] ?? 0) * (1 - alpha)))
    .map((c) => c.toString(16).padStart(2, '0'))
    .join('')}`;
};

/** WCAG 2 contrast ratio between two opaque hex colors. */
export const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};
