import { type ConfigContext, type ExpoConfig } from 'expo/config';
import { type ConfigPlugin, withAndroidManifest } from 'expo/config-plugins';

import { appVersionCode } from './plugins/appVersion';
import { withOpossumPush } from './plugins/withOpossumPush';
import { withReleaseSigning } from './plugins/withReleaseSigning';

// Same values as src/lib/appIdentity.ts (Expo's config loader can't import app source files);
// appIdentity.test.ts checks they match.
const APP_NAME = 'Opossum Split';
const ANDROID_PACKAGE = 'tech.opossum.split';
const IOS_BUNDLE_ID = 'tech.opossum.split';

/** The website pages the app can show (B3c App Links). */
const APP_LINK_PREFIXES = ['/join-group', '/groups/', '/expenses/', '/balances'];

/** Opossum plum: app tiles are always plum (brand rule). */
const PLUM = '#3B1F3A';

/**
 * APP_VARIANT=dev builds "Opossum Split Dev": its own application ID, name and scheme, so it
 * installs next to the real app, and plain HTTP allowed for a local development server
 * (EXPO_PUBLIC_API_URL=http://10.0.2.2:3000). Never used for a release.
 */
const isDev = () => 'dev' === process.env.APP_VARIANT;

/** Allows plain HTTP: only in the dev variant, for the local server. */
const withDevCleartext: ConfigPlugin = (config) =>
  withAndroidManifest(config, (mod) => {
    const app = mod.modResults.manifest.application?.[0];
    if (app) {
      app.$['android:usesCleartextTraffic'] = 'true';
    }
    return mod;
  });

// The release workflow sets APP_VERSION from the release tag (see RELEASING.md).
const APP_VERSION = process.env.APP_VERSION || '1.0.0';

const appConfig = ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: isDev() ? `${APP_NAME} Dev` : APP_NAME,
  slug: 'opossum-split',
  // opossumsplit://join-group?…, and the Google sign-in return (the server accepts it since B2c-1)
  scheme: isDev() ? 'opossumsplitdev' : 'opossumsplit',
  version: APP_VERSION,
  // Over-the-air JS updates from Expo Update (see RELEASING.md). The fingerprint policy hashes the
  // native code and config, so an update only reaches binaries built from the same native code.
  // The default check on launch downloads in the background and applies on the next launch.
  runtimeVersion: { policy: 'fingerprint' },
  // Off until Opossum Split has its own Expo project (B3): the old settings pointed at upstream's.
  updates: { enabled: false },
  orientation: 'portrait',
  icon: './assets/brand/app-icon.png',
  // Follows the system appearance; colors come from semantic tokens (src/theme/tokens.ts).
  userInterfaceStyle: 'automatic',
  ios: {
    bundleIdentifier: isDev() ? `${IOS_BUNDLE_ID}.dev` : IOS_BUNDLE_ID,
    supportsTablet: true,
    usesAppleSignIn: true,
    // Only standard HTTPS, which is exempt from export compliance paperwork.
    infoPlist: { ITSAppUsesNonExemptEncryption: false },
    // TODO: enable universal links once https://split.opossum.tech/.well-known/apple-app-site-association
    // is served: associatedDomains: ['applinks:split.opossum.tech'],
  },
  android: {
    // Added by libraries, never used: drawing over other apps, biometrics (B3d, Play's forms)
    blockedPermissions: [
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.USE_BIOMETRIC',
      'android.permission.USE_FINGERPRINT',
    ],
    // Play refuses a version code it has seen: one per app version (B3d)
    versionCode: appVersionCode(APP_VERSION),
    package: isDev() ? `${ANDROID_PACKAGE}.dev` : ANDROID_PACKAGE,
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? undefined,
    // The supplied Opossum Split layers; the monochrome one is for Android's themed icons.
    adaptiveIcon: {
      foregroundImage: './assets/brand/adaptive-foreground.png',
      backgroundImage: './assets/brand/adaptive-background.png',
      monochromeImage: './assets/brand/adaptive-monochrome.png',
      backgroundColor: PLUM,
    },
    // split.opossum.tech links open the app (B3c), checked against /.well-known/assetlinks.json.
    // Only the pages the app has; +native-intent.tsx maps each website path to its screen.
    ...(isDev()
      ? {}
      : {
          intentFilters: [
            {
              action: 'VIEW',
              autoVerify: true,
              category: ['BROWSABLE', 'DEFAULT'],
              data: APP_LINK_PREFIXES.map((pathPrefix) => ({
                scheme: 'https',
                host: 'split.opossum.tech',
                pathPrefix,
              })),
            },
          ],
        }),
  },
  plugins: [
    'expo-router',
    'expo-status-bar',
    // The app icon's long-press shortcuts: plum circles with cream glyphs (B1 call 25)
    [
      'expo-quick-actions',
      {
        androidIcons: {
          shortcut_add: {
            foregroundImage: './assets/shortcuts/shortcut_add.png',
            backgroundColor: PLUM,
          },
          shortcut_group: {
            foregroundImage: './assets/shortcuts/shortcut_group.png',
            backgroundColor: PLUM,
          },
          shortcut_settle: {
            foregroundImage: './assets/shortcuts/shortcut_settle.png',
            backgroundColor: PLUM,
          },
        },
      },
    ],
    // No biometrics, so no Face ID usage text.
    ['expo-secure-store', { faceIDPermission: false }],
    'expo-localization',
    'expo-font',
    'expo-image',
    'expo-background-task',
    'expo-apple-authentication',
    'expo-web-browser',
    [
      'expo-image-picker',
      {
        photosPermission: 'Opossum Split uses your photos to attach receipts to expenses.',
        cameraPermission: 'Opossum Split uses the camera to take photos of receipts.',
        // Photos only, never video.
        microphonePermission: false,
      },
    ],
    [
      'expo-notifications',
      // The one-colour small Split mark, plum (B1 call 26); Android draws through our own module
      { icon: './assets/notification-icon.png', color: PLUM, defaultChannel: 'expenses' },
    ],
    [
      'expo-splash-screen',
      {
        image: './assets/brand/splash-mark.png',
        imageWidth: 200,
        backgroundColor: PLUM,
        dark: { backgroundColor: PLUM },
      },
    ],
  ],
  extra: { ...config.extra },
  experiments: {
    typedRoutes: true,
  },
});

export default (context: ConfigContext): ExpoConfig => {
  const config = appConfig(context);
  if (isDev()) {
    // No notifications in the dev variant: it has no Firebase app of its own (B3 spec, section 5)
    return withDevCleartext(config);
  }
  // Our own Android notification receiver (B3a) replaces Expo's
  const withPush = withOpossumPush(config);
  // The upload key, outside the repo (B3): OPOSSUM_SIGNING is the path of its properties file
  const signing = process.env.OPOSSUM_SIGNING;
  return signing ? withReleaseSigning(withPush, signing) : withPush;
};
