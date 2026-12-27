// Plain JavaScript: Expo's config loader compiles app.config.ts but can't require other .ts files.

/**
 * Play's version code for an app version (B3d): major × 1 000 000 + minor × 1 000 + patch, so a
 * later version always has a higher code. Only `X.Y.Z` with minor and patch under 1000.
 * @param {string} version @returns {number}
 */
const appVersionCode = (version) => {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(version);
  if (!match) {
    throw new Error(`App version must be X.Y.Z (each under 1000), got "${version}"`);
  }
  const [, major, minor, patch] = match.map(Number);
  return major * 1_000_000 + minor * 1_000 + patch;
};

module.exports = { appVersionCode };
