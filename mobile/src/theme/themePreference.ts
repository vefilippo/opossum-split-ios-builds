/**
 * The theme setting in Account (call 22): light, dark or the phone's. Pure, so it can be tested.
 */
export type ThemeSetting = 'system' | 'light' | 'dark';

/** Where the setting is kept (read synchronously at launch, before colours are built). */
export const THEME_STORAGE_KEY = 'theme';

export const parseThemeSetting = (raw: string | null): ThemeSetting =>
  'light' === raw || 'dark' === raw ? raw : 'system';

export const resolveTheme = (setting: ThemeSetting, systemDark: boolean): 'light' | 'dark' =>
  'system' === setting ? (systemDark ? 'dark' : 'light') : setting;

/**
 * What to tell Android's appearance for a setting. An explicit light/dark sticks for the whole
 * process, so "Same as the phone" has to hand control back ('unspecified').
 */
export const nativeSchemeFor = (setting: ThemeSetting): 'unspecified' | 'light' | 'dark' =>
  'system' === setting ? 'unspecified' : setting;
