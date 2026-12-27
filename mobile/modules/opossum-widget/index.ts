/**
 * Opossum Split's Android home-screen widgets (B3b): the app hands over its session (and clears it
 * at sign-out) and asks for a refresh after each sync; the widgets fetch and draw by themselves.
 */
import { Platform, requireOptionalNativeModule } from 'expo-modules-core';

type Native = {
  setSession(token: string, apiUrl: string, lang: string): Promise<void>;
  clearSession(): Promise<void>;
  refresh(): Promise<void>;
};

const native = 'android' === Platform.OS ? requireOptionalNativeModule<Native>('OpossumWidget') : null;

export type WidgetSession = { token: string; apiUrl: string; lang: string };

export const setWidgetSession = async (session: WidgetSession | null) => {
  if (!native) {
    return;
  }
  await (session
    ? native.setSession(session.token, session.apiUrl, session.lang)
    : native.clearSession());
};

export const refreshWidgets = async () => {
  await native?.refresh();
};
