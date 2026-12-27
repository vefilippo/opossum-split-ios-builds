// Plain JavaScript: Expo's config loader compiles app.config.ts but can't require other .ts files.
const { withAppBuildGradle } = require('expo/config-plugins');

/**
 * Release builds signed with Opossum Split's upload key (B3 spec, section 0). The keystore and its
 * passwords stay outside the repo, in a properties file (storeFile, storePassword, keyAlias,
 * keyPassword) whose path comes from OPOSSUM_SIGNING at build time. Without it, release builds keep
 * the debug key, as before.
 */
const MARKER = '// Opossum Split upload key';

/** @param {string} buildGradle @param {string} propertiesPath @returns {string} */
const applyReleaseSigning = (buildGradle, propertiesPath) => {
  if (buildGradle.includes(MARKER)) {
    return buildGradle;
  }
  const path = propertiesPath.replace(/\\/g, '/');
  const load = `${MARKER}\ndef uploadSigning = new Properties()\nnew File('${path}').withInputStream { uploadSigning.load(it) }\n\nandroid {`;
  const release = `    signingConfigs {
        release {
            storeFile file(uploadSigning['storeFile'])
            storePassword uploadSigning['storePassword']
            keyAlias uploadSigning['keyAlias']
            keyPassword uploadSigning['keyPassword']
        }`;
  const releaseType = /(buildTypes \{[\s\S]*?\n {8}release \{[\s\S]*?)signingConfig signingConfigs\.debug/;

  return buildGradle
    .replace(releaseType, '$1signingConfig signingConfigs.release')
    .replace(/^android \{/m, load)
    .replace('    signingConfigs {', release);
};

/** @type {import('expo/config-plugins').ConfigPlugin<string>} */
const withReleaseSigning = (config, propertiesPath) =>
  withAppBuildGradle(config, (mod) => {
    mod.modResults.contents = applyReleaseSigning(mod.modResults.contents, propertiesPath);
    return mod;
  });

module.exports = { applyReleaseSigning, withReleaseSigning };
