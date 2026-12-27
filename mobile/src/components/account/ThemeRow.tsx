import * as SecureStore from 'expo-secure-store';
import * as Updates from 'expo-updates';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Appearance, Platform } from 'react-native';

import { ListRow, PopUpButton, SettingsIcon, icons, toast } from '@/components/ui';
import {
  THEME_STORAGE_KEY,
  type ThemeSetting,
  nativeSchemeFor,
  parseThemeSetting,
} from '@/theme/themePreference';

const readSetting = (): ThemeSetting => {
  try {
    return parseThemeSetting(SecureStore.getItem(THEME_STORAGE_KEY));
  } catch {
    return 'system';
  }
};

/**
 * Account: light, dark or the phone's (call 22). iOS changes at once. Android builds its colours at
 * launch, so a change reloads the app; if it can't, it applies the next time the app opens.
 */
export const ThemeRow = () => {
  const { t } = useTranslation();
  const [setting, setSetting] = useState(readSetting);
  const labels: Record<ThemeSetting, string> = {
    system: t('droid.theme_system'),
    light: t('droid.theme_light'),
    dark: t('droid.theme_dark'),
  };

  const choose = (id: string) => {
    const next = parseThemeSetting(id);
    if (next === setting) {
      return;
    }
    setSetting(next);
    // Android keeps an explicit scheme for the whole process: set (or hand back) before reloading
    if ('web' !== Platform.OS) {
      Appearance.setColorScheme(nativeSchemeFor(next));
    }
    if ('ios' === Platform.OS) {
      SecureStore.setItemAsync(THEME_STORAGE_KEY, next).catch(console.warn);
      return;
    }
    SecureStore.setItemAsync(THEME_STORAGE_KEY, next)
      .then(() => Updates.reloadAsync())
      .catch(() => toast.success(t('droid.theme_restart')));
  };

  return (
    <ListRow
      left={<SettingsIcon name={icons.theme} color="indigo" />}
      title={t('droid.theme')}
      right={
        <PopUpButton
          value={labels[setting]}
          onSelect={choose}
          actions={(['system', 'light', 'dark'] as const).map((id) => ({
            id,
            title: labels[id],
            state: id === setting ? 'on' : 'off',
          }))}
        />
      }
    />
  );
};
