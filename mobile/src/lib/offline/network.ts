/** What expo-network reports. */
export type NetworkReading = {
  isConnected?: boolean | null;
  isInternetReachable?: boolean | null;
};

/** The offline banner (B3c): shown only when the phone reports no connection, never while unknown. */
export const isOffline = (state: NetworkReading) =>
  false === state.isConnected || false === state.isInternetReachable;

/**
 * No network at all, so asking the server is pointless. `isInternetReachable: false` isn't enough
 * for that: some networks block Google's check but reach our server.
 */
export const hasNoConnection = (state: NetworkReading) => false === state.isConnected;
