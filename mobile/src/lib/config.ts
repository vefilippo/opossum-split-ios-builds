import { DEFAULT_API_URL } from './appIdentity';

/** Base URL of the Opossum Split web app/API, without a trailing slash. */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? DEFAULT_API_URL).replace(/\/+$/, '');

/**
 * The website's Google OAuth client id (public: it is in every Google sign-in URL). The account
 * picker asks Google for an ID token for it (B3c). Only real builds set it: the dev variant's app
 * id isn't registered with Google, so it signs in through the browser.
 */
export const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim() ?? '';
