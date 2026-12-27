import {
  QueryClient,
  QueryClientProvider,
  focusManager,
  onlineManager,
} from '@tanstack/react-query';
import { addNetworkStateListener, getNetworkStateAsync } from 'expo-network';
import React, { useEffect, useState } from 'react';
import { AppState, LogBox, Platform } from 'react-native';

import { api, createTrpcClient, isUnauthorizedError } from '@/lib/api';
import { followNetwork } from '@/lib/offline/followNetwork';
import { usePhoneState } from '@/lib/offline/phoneState';
import { eraseSavedData, openSavedData, savedCache } from '@/lib/offline/savedData';
import { keepSavedQueries } from '@/lib/offline/savedKeys';
import { useAuthStore } from '@/store/authStore';

import { usePrefetch } from './usePrefetch';

// React Query 4 warns about the custom logger below on every launch.
LogBox.ignoreLogs(['Passing a custom logger has been deprecated']);

const createQueryClient = () => {
  const client = new QueryClient({
    // Failed requests are shown as toasts. Logged as errors they'd also open the dev error overlay.
    logger: { log: console.info, warn: console.warn, error: console.warn },
    defaultOptions: {
      queries: {
        staleTime: 30 * 1000,
        retry: (failureCount, error) => !isUnauthorizedError(error) && 2 > failureCount,
      },
      // Without a connection a change fails at once. By default it would wait and then be made
      // later, behind the person's back: only the outbox may do that.
      mutations: { networkMode: 'always' },
    },
  });
  keepSavedQueries(client);
  return client;
};

const followPhone = followNetwork({
  read: getNetworkStateAsync,
  onChange: (listener) => {
    const subscription = addNetworkStateListener(listener);
    return () => subscription.remove();
  },
  setOffline: (offline) => usePhoneState.setState({ offline }),
  onForeground: (listener) => {
    const subscription = AppState.addEventListener('change', (state) => {
      if ('active' === state) {
        listener();
      }
    });
    return () => subscription.remove();
  },
});

/** Inside the providers, for the hooks that need them. */
const Prefetch = () => {
  usePrefetch();
  return null;
};

export const ApiProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [queryClient] = useState(createQueryClient);
  const [trpcClient] = useState(createTrpcClient);
  const status = useAuthStore((state) => state.status);
  const userId = useAuthStore((state) => state.user?.id ?? null);

  // Without a connection, queries wait for one instead of failing.
  useEffect(() => onlineManager.setEventListener(followPhone), []);

  // React Query only knows about browser focus; refetch when the app comes back to the foreground.
  useEffect(() => {
    if ('web' === Platform.OS) {
      return;
    }

    const subscription = AppState.addEventListener('change', (state) => {
      focusManager.setFocused('active' === state);
      if ('active' !== state) {
        void savedCache.flush();
      }
    });

    return () => subscription.remove();
  }, []);

  // Never show one account's cached or saved data to the next.
  useEffect(() => {
    if ('signedOut' === status) {
      queryClient.clear();
      void eraseSavedData();
    } else if ('signedIn' === status) {
      void openSavedData(queryClient, userId);
    }
  }, [queryClient, status, userId]);

  return (
    <api.Provider client={trpcClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>
        <Prefetch />
        {children}
      </QueryClientProvider>
    </api.Provider>
  );
};
