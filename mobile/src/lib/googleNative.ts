/**
 * Google sign-in with Android's account picker (B3c): what to do with what the picker returned.
 * Kept free of React Native so it can be unit tested.
 */
export type GoogleIdTokenResult =
  { idToken: string } | { error: 'cancelled' | 'unavailable' | 'failed' };

/**
 * `token`: sign in with it. `cancel`: the person closed the picker, nothing happens. `browser`: the
 * picker can't be used here (not Android, the dev variant, no client id, or no Google account or
 * services on the phone), so the browser sign-in runs instead. `error`: tell the person it failed.
 */
export const googleSignInPath = (
  result: GoogleIdTokenResult | null,
  canUseNative: boolean,
): 'token' | 'cancel' | 'browser' | 'error' => {
  if (!canUseNative || !result) {
    return 'browser';
  }
  if ('idToken' in result) {
    return 'token';
  }
  if ('cancelled' === result.error) {
    return 'cancel';
  }
  return 'unavailable' === result.error ? 'browser' : 'error';
};
