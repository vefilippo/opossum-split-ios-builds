/**
 * The size to ask SymbolView for. On Android it draws the icon as text, which grows with the font
 * size of the phone while its box doesn't, and the icon is cut: divide that growth out.
 */
export const glyphSize = (size: number, fontScale: number, os: string) =>
  'android' === os ? size / fontScale : size;
