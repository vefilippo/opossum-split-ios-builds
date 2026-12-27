import { CLIENT_FEATURES_HEADER, MULTI_PAYER_FEATURE } from '~/utils/multiPayer';

/**
 * Headers for every API request: the session token, and what this app supports. The server lets
 * only clients that know about several payers create or change expenses several people paid. The
 * answers are not kept in the phone's network cache: they would outlive a sign-out.
 */
export const getRequestHeaders = (token: string | null | undefined): Record<string, string> => ({
  'Cache-Control': 'no-store',
  [CLIENT_FEATURES_HEADER]: MULTI_PAYER_FEATURE,
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
});
