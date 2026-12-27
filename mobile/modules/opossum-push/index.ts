/**
 * Opossum Split's own Android notifications (B3a): the Firebase token, its refreshes, and the
 * notification channels named in the app's language. The drawing happens natively when a
 * message arrives (NotificationDrawer.kt); the server writes every word.
 */
import { type EventSubscription, Platform, requireOptionalNativeModule } from 'expo-modules-core';

/** The four notification kinds: Android channels and the Account switches (B1 call 22). */
export type PushChannel = 'expenses' | 'repeating' | 'payments' | 'groups' | 'feedback';

type Native = {
  getFcmToken(): Promise<string | null>;
  ensureChannels(names: Record<PushChannel, string>): Promise<void>;
  setSignedIn(signedIn: boolean): Promise<void>;
  addListener(event: 'onToken', listener: (event: { token: string }) => void): EventSubscription;
};

const native =
  'android' === Platform.OS ? requireOptionalNativeModule<Native>('OpossumPush') : null;

/** The phone's Firebase token, or null without Firebase (no google-services.json in the build). */
export const getFcmToken = async () => (native ? native.getFcmToken() : null);

export const addTokenListener = (listener: (token: string) => void) =>
  native?.addListener('onToken', ({ token }) => listener(token)) ?? { remove: () => undefined };

export const ensureChannels = async (names: Record<PushChannel, string>) => {
  await native?.ensureChannels(names);
};

/** Whether messages are shown. Until it is first set they are, as before this existed. */
export const setSignedIn = async (signedIn: boolean) => {
  await native?.setSignedIn(signedIn);
};

export const isOpossumPushAvailable = () => null !== native;
