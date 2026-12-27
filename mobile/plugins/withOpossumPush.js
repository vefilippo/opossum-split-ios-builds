// Plain JavaScript: Expo's config loader compiles app.config.ts but can't require other .ts files.
const { withAndroidManifest } = require('expo/config-plugins');

/**
 * Android notifications are received and drawn by our own module (mobile/modules/opossum-push,
 * B3a), so Expo's Firebase receiver is removed from the merged manifest: exactly one service gets
 * Firebase's messages. With OPOSSUM_PUSH_DEBUG=1 the module also writes its token to a file the
 * owner's PC can read over adb (test builds only; never in a build for friends).
 */
const EXPO_SERVICE = 'expo.modules.notifications.service.ExpoFirebaseMessagingService';
const DEBUG_META = 'tech.opossum.push.DEBUG_TOKEN_FILE';

/**
 * @param {{ manifest: any }} androidManifest
 * @param {{ debugTokenFile: boolean }} options
 */
const applyOpossumPush = (androidManifest, { debugTokenFile }) => {
  const root = androidManifest.manifest;
  root.$['xmlns:tools'] = 'http://schemas.android.com/tools';
  const app = root.application[0];

  app.service = (app.service ?? []).filter((s) => EXPO_SERVICE !== s.$['android:name']);
  app.service.push({ $: { 'android:name': EXPO_SERVICE, 'tools:node': 'remove' } });

  app['meta-data'] = (app['meta-data'] ?? []).filter((m) => DEBUG_META !== m.$['android:name']);
  if (debugTokenFile) {
    app['meta-data'].push({ $: { 'android:name': DEBUG_META, 'android:value': 'true' } });
  }
  if (0 === app['meta-data'].length) {
    delete app['meta-data'];
  }
  return androidManifest;
};

/** @type {import('expo/config-plugins').ConfigPlugin} */
const withOpossumPush = (config) =>
  withAndroidManifest(config, (mod) => {
    mod.modResults = applyOpossumPush(mod.modResults, {
      debugTokenFile: '1' === process.env.OPOSSUM_PUSH_DEBUG,
    });
    return mod;
  });

module.exports = { applyOpossumPush, withOpossumPush };
