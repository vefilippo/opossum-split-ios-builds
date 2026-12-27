import { type NativeStackNavigationOptions } from 'expo-router';

/**
 * Android's settle up and New group: a see-through route hosting the app's bottom sheet, so the
 * page it opened from shows behind the sheet's dim layer. Applied last, as the screens' default
 * background (`groupedScreenOptions`) would otherwise turn the route into a flat panel.
 */
export const withSheetRoute = (
  base: NativeStackNavigationOptions,
): NativeStackNavigationOptions => ({
  ...base,
  presentation: 'transparentModal',
  animation: 'none',
  headerShown: false,
  contentStyle: { backgroundColor: 'transparent' },
});
