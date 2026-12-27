/**
 * Google sign-in with Android's account picker (B3c, Credential Manager): an ID token for the
 * website's Google client, which the server checks (POST /api/mobile/auth/google).
 */
import { Platform, requireOptionalNativeModule } from 'expo-modules-core';

import type { GoogleIdTokenResult } from '../../src/lib/googleNative';

type Native = { getGoogleIdToken(serverClientId: string): Promise<GoogleIdTokenResult> };

const native =
  'android' === Platform.OS ? requireOptionalNativeModule<Native>('OpossumGoogle') : null;

export const isGooglePickerAvailable = () => null !== native;

export const getGoogleIdToken = async (serverClientId: string): Promise<GoogleIdTokenResult> =>
  native ? native.getGoogleIdToken(serverClientId) : { error: 'unavailable' };
