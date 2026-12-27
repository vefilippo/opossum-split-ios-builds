import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState } from 'react-native';

import { setWidgetSession } from '../../modules/opossum-widget';
import { API_URL } from '@/lib/config';
import { widgetOnForeground, widgetSessionFor } from '@/lib/widgetSync';
import { useAuthStore } from '@/store/authStore';

/**
 * Keeps the home-screen widgets (B3b) on the signed-in person: hands them the session and the
 * app's language, and hands it over again when the app comes back to the front. Mount once, in the
 * signed-in layout. Signing out clears them (authStore.clearSession).
 */
export const useWidgetSync = () => {
  const token = useAuthStore((state) => state.token);
  const { i18n } = useTranslation();
  const lang = i18n.language;

  useEffect(() => {
    const session = widgetSessionFor(token, API_URL, lang);
    if (session) {
      setWidgetSession(session).catch(console.warn);
    }
  }, [token, lang]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if ('active' === state) {
        widgetOnForeground(token, API_URL, lang, setWidgetSession).catch(console.warn);
      }
    });
    return () => subscription.remove();
  }, [token, lang]);
};
