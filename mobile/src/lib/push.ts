/**
 * Expo push notifications: permission, the device's Expo push token and registering it with the
 * API (`user.registerPushToken`). The backend sends `data.url` with a web-style path such as
 * `/expenses/123`; `getPushRoute` maps it to an app route.
 *
 * Push requires a native build. Android emulators with Google Play services work too; web and
 * iOS simulators report `unsupported`.
 */
import { createTRPCProxyClient, httpLink } from '@trpc/client';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import superjson from 'superjson';

import type { AppRouter } from '~/server/api/root';

import i18n from '../i18n';
import { ensureChannels, getFcmToken, setSignedIn } from '../../modules/opossum-push';
import { API_URL } from './config';
import { CHANNELS, type PushChannel, applyChannelChange, migrateOptOut } from './pushPrefs';
import { storage } from './storage';

/** The token this device registered with the server, so it can be unregistered at sign-out. */
const TOKEN_KEY = 'opossum.split.pushToken';
/** Set when the user turned notifications off in the app, so we don't re-register on launch. */
const OPTED_OUT_KEY = 'opossum.split.pushOptedOut';
/** Set once we asked for permission, so the post-expense prompt only shows once. */
const ASKED_KEY = 'opossum.split.pushAsked';
/** Android (B3a): the kinds of notification this phone turned off, as a JSON list. */
const MUTED_KEY = 'opossum.split.pushMuted';

/** Before B3a, Android had one channel; ours are the four kinds (expenses, repeating, …). */
const OLD_ANDROID_CHANNEL_ID = 'default';

export type PushState = 'unsupported' | 'undetermined' | 'denied' | 'disabled' | 'enabled';

/** `unavailable` means the build has no EAS project id, so there is no Expo push token. */
export type EnablePushResult = 'enabled' | 'denied' | 'unsupported' | 'unavailable';

export const isPushSupported = () =>
  'android' === Platform.OS || ('ios' === Platform.OS && Device.isDevice);

const getProjectId = (): string | undefined => {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: unknown } } | undefined;
  const projectId = Constants.easConfig?.projectId ?? extra?.eas?.projectId;
  return 'string' === typeof projectId && projectId ? projectId : undefined;
};

/**
 * A tRPC client with an explicit session token. Push calls happen outside React and must use the
 * token they were started with, not whatever the store holds by then.
 */
const createClient = (sessionToken: string) =>
  createTRPCProxyClient<AppRouter>({
    transformer: superjson as unknown as AppRouter['_def']['_config']['transformer'],
    links: [
      httpLink({
        url: `${API_URL}/api/trpc`,
        headers: () => ({ Authorization: `Bearer ${sessionToken}` }),
      }),
    ],
  });

const readFlag = async (key: string) => '1' === (await storage.getItem(key));

const setFlag = (key: string, value: boolean) =>
  value ? storage.setItem(key, '1') : storage.removeItem(key);

/** Shows notifications as banners while the app is open too. Call once at startup. */
export const configurePushHandler = () => {
  if (!isPushSupported()) {
    return;
  }

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
};

/**
 * Android's four channels, named in the app's language (Android 13+ only shows the permission
 * prompt once a channel exists). The pre-B3a "default" channel goes.
 */
const ensureAndroidChannel = async () => {
  if ('android' !== Platform.OS) {
    return;
  }

  const t = i18n.t.bind(i18n);
  await ensureChannels({
    expenses: t('droid.notif_expenses'),
    repeating: t('droid.notif_repeating'),
    payments: t('droid.notif_payments'),
    groups: t('droid.notif_groups'),
    feedback: t('droid.notif_feedback'),
  });
  await Notifications.deleteNotificationChannelAsync(OLD_ANDROID_CHANNEL_ID).catch(() => undefined);
};

/** The kinds this phone turned off; the old single "off" becomes all four (once). */
export const getMutedChannels = async (): Promise<PushChannel[]> => {
  const saved = await storage.getItem(MUTED_KEY);
  let muted: PushChannel[] | null = null;
  try {
    const parsed: unknown = saved ? JSON.parse(saved) : null;
    muted = Array.isArray(parsed) ? CHANNELS.filter((channel) => parsed.includes(channel)) : null;
  } catch {
    muted = null;
  }
  if (null === muted) {
    muted = migrateOptOut(await readFlag(OPTED_OUT_KEY), null);
    await storage.setItem(MUTED_KEY, JSON.stringify(muted));
  }
  return muted;
};

export const getPushState = async (): Promise<PushState> => {
  if (!isPushSupported()) {
    return 'unsupported';
  }

  const permission = await Notifications.getPermissionsAsync();

  if (!permission.granted) {
    return permission.canAskAgain ? 'undetermined' : 'denied';
  }

  const [token, optedOut] = await Promise.all([
    storage.getItem(TOKEN_KEY),
    readFlag(OPTED_OUT_KEY),
  ]);

  return token && !optedOut ? 'enabled' : 'disabled';
};

/** Android: our own receiver's Firebase token (B3a). iOS: the Expo token, as before. */
const getDeviceToken = async (): Promise<{ token: string; provider: 'fcm' | 'expo' } | null> => {
  if ('android' === Platform.OS) {
    const token = await getFcmToken();
    return token ? { token, provider: 'fcm' } : null;
  }
  const projectId = getProjectId();
  if (!projectId) {
    return null;
  }
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
  return { token, provider: 'expo' };
};

/** Registers this device with its token, the app's language and its switches. */
export const registerDevice = async (sessionToken: string) => {
  const device = await getDeviceToken();

  if (!device) {
    return false;
  }

  const { token, provider } = device;
  const previous = await storage.getItem(TOKEN_KEY);
  const client = createClient(sessionToken);

  if (previous && previous !== token) {
    await client.user.unregisterPushToken.mutate({ token: previous }).catch(console.warn);
  }

  await client.user.registerPushToken.mutate({
    token,
    platform: 'ios' === Platform.OS ? 'ios' : 'android',
    deviceName: (Device.deviceName ?? Device.modelName)?.slice(0, 100) ?? null,
    provider,
    locale: i18n.language,
    mutedChannels: 'android' === Platform.OS ? await getMutedChannels() : [],
  });
  await storage.setItem(TOKEN_KEY, token);
  return true;
};

/** Asks for permission if needed, then registers this device. Throws if the server call fails. */
export const enablePush = async (sessionToken: string): Promise<EnablePushResult> => {
  if (!isPushSupported()) {
    return 'unsupported';
  }

  await ensureAndroidChannel();

  let permission = await Notifications.getPermissionsAsync();

  if (!permission.granted && permission.canAskAgain) {
    await setFlag(ASKED_KEY, true);
    permission = await Notifications.requestPermissionsAsync();
  }

  if (!permission.granted) {
    return 'denied';
  }

  if (!(await registerDevice(sessionToken))) {
    return 'unavailable';
  }

  await setFlag(OPTED_OUT_KEY, false);
  return 'enabled';
};

/** Stops notifications to this device for the signed-in user. Permission stays as it is. */
export const disablePush = async (sessionToken: string) => {
  if (!isPushSupported()) {
    return;
  }

  const token = await storage.getItem(TOKEN_KEY);

  if (token) {
    await createClient(sessionToken).user.unregisterPushToken.mutate({ token });
  }

  await storage.removeItem(TOKEN_KEY);
  await setFlag(OPTED_OUT_KEY, true);
};

/**
 * Re-registers on launch when notifications are on, since the Expo token can change and another
 * account may have taken it over. Never prompts.
 */
export const syncPush = async (sessionToken: string) => {
  if (!isPushSupported()) {
    return;
  }
  // Android keeps its token registered: the four switches say what it gets (B3a)
  if ('android' === Platform.OS) {
    await getMutedChannels();
    await setFlag(OPTED_OUT_KEY, false);
  } else if (await readFlag(OPTED_OUT_KEY)) {
    return;
  }

  const permission = await Notifications.getPermissionsAsync();

  if (!permission.granted) {
    return;
  }

  await ensureAndroidChannel();
  await registerDevice(sessionToken);
};

/**
 * Whether to offer notifications after an expense: on a device, while the permission was never
 * asked for, and only until the user answered once (`markPushOffered`).
 */
export const shouldOfferPush = async () => {
  if (!isPushSupported()) {
    return false;
  }

  const [asked, optedOut, permission] = await Promise.all([
    readFlag(ASKED_KEY),
    readFlag(OPTED_OUT_KEY),
    Notifications.getPermissionsAsync(),
  ]);

  return !asked && !optedOut && !permission.granted && permission.canAskAgain;
};

/** Remembers that the user answered the offer, whatever the answer. */
export const markPushOffered = () => setFlag(ASKED_KEY, true);

/** The token this device registered, sent with sign-out so the server stops using it. */
export const getRegisteredPushToken = () => storage.getItem(TOKEN_KEY);

/**
 * Forgets the registered token once signed out. Keeps the opt-out choice, so the next sign-in on
 * this device registers again only if notifications were on.
 */
export const forgetRegisteredPushToken = () => storage.removeItem(TOKEN_KEY);

/** Android: messages that still arrive are not shown, and those shown go. */
export const stopNotifications = async () => {
  if (!isPushSupported()) {
    return;
  }
  try {
    await setSignedIn(false);
  } finally {
    await Notifications.dismissAllNotificationsAsync();
  }
};

/** Undoes `stopNotifications`, for whoever is signed in. */
export const allowNotifications = () => setSignedIn(true);

export { getPushRoute } from './pushRoute';

/** Android (B3a): turns one kind of notification on or off for this phone. */
export const setChannelMuted = async (
  sessionToken: string,
  channel: PushChannel,
  muted: boolean,
) => {
  const token = await storage.getItem(TOKEN_KEY);
  return applyChannelChange(
    await getMutedChannels(),
    channel,
    !muted,
    async (next) => {
      if (token) {
        await createClient(sessionToken).user.setPushChannels.mutate({
          token,
          mutedChannels: next,
        });
      }
    },
    (next) => storage.setItem(MUTED_KEY, JSON.stringify(next)),
  );
};
