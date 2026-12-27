import { httpBatchLink } from '@trpc/client';
import { createTRPCReact } from '@trpc/react-query';
import { type inferRouterInputs, type inferRouterOutputs } from '@trpc/server';
import superjson from 'superjson';

import type { AppRouter } from '~/server/api/root';

import { getAuthToken, useAuthStore } from '@/store/authStore';

import { API_URL } from './config';
import { getRequestHeaders } from './requestHeaders';
import { endSessionOn401 } from './sessionLink';

export { isUnauthorizedError } from './sessionLink';

/** Typed tRPC hooks for the web app's router, e.g. `api.user.me.useQuery()`. */
export const api = createTRPCReact<AppRouter>();

export const createTrpcClient = () =>
  api.createClient({
    // AppRouter's types point at the web's copy of superjson. Same library, separate declarations.
    transformer: superjson as unknown as AppRouter['_def']['_config']['transformer'],
    links: [
      // The protected routes in app/_layout.tsx send the person back to sign-in
      endSessionOn401({
        sentWith: ({ context }) => (context.sessionToken as string | null | undefined) ?? null,
        onEnded: (token) => void useAuthStore.getState().clearSession('ended', token),
      }),
      httpBatchLink({
        url: `${API_URL}/api/trpc`,
        headers: ({ opList }) => {
          const token = getAuthToken();
          // Noted on each request of the batch: a 401 is about the token it was sent with
          opList.forEach(({ context }) => {
            context.sessionToken = token;
          });
          return getRequestHeaders(token);
        },
      }),
    ],
  });

/** e.g. `RouterOutputs['user']['getBalances']` */
export type RouterInputs = inferRouterInputs<AppRouter>;
export type RouterOutputs = inferRouterOutputs<AppRouter>;
