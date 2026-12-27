/**
 * The app's one outbox, wired to the server, the phone's files and the session. Everything it does
 * is in outbox.ts and sender.ts; here it only gets what it needs.
 */
import { createTRPCProxyClient, httpLink } from '@trpc/client';
import * as Crypto from 'expo-crypto';
import { File } from 'expo-file-system';
import { getNetworkStateAsync } from 'expo-network';
import superjson from 'superjson';

import type { AppRouter } from '~/server/api/root';

import { API_URL } from '@/lib/config';
import { getRequestHeaders } from '@/lib/requestHeaders';
import { endSessionOn401 } from '@/lib/sessionLink';
import { getAuthToken, setOutboxEraser, useAuthStore } from '@/store/authStore';

import { deletePhoto, textFiles } from './files';
import { emptyingFiles } from './leftovers';
import { hasNoConnection } from './network';
import { createOutbox } from './outbox';
import { PhotoMissingError, StorageAnsweredError } from './sendError';

/**
 * One request per item, never batched with the screens' own: it can then be given up on its own.
 * The token is read once, right after the outbox checked whose session it is.
 */
const clientForThisSession = () => {
  const token = getAuthToken();
  return createTRPCProxyClient<AppRouter>({
    // AppRouter's types point at the web's copy of superjson. Same library, separate declarations.
    transformer: superjson as unknown as AppRouter['_def']['_config']['transformer'],
    links: [
      endSessionOn401({
        sentWith: () => token,
        onEnded: (sentWith) => void useAuthStore.getState().clearSession('ended', sentWith),
      }),
      httpLink({ url: `${API_URL}/api/trpc`, headers: () => getRequestHeaders(token) }),
    ],
  });
};

export const useOutbox = createOutbox({
  files: emptyingFiles(textFiles),
  deletePhoto,
  newId: () => Crypto.randomUUID(),
  now: () => Date.now(),
  signedInAs: () => useAuthStore.getState().user?.id ?? null,
  // Unknown counts as online: a request that fails is handled anyway
  isOffline: async () => hasNoConnection(await getNetworkStateAsync().catch(() => ({}))),
  // The request already carries the item's key and photo (sender.ts)
  send: async ({ request }, signal) => {
    const client = clientForThisSession();
    if ('group' === request.route) {
      await client.group.addOrEditExpense.mutate(request.input, { signal });
    } else {
      await client.user.addOrEditExpense.mutate(request.input, { signal });
    }
  },
  uploadPhoto: async (photo, signal) => {
    const file = new File(photo.uri);
    if (!file.exists) {
      throw new PhotoMissingError('The photo is no longer on this phone');
    }
    const { fileUrl, key } = await clientForThisSession().user.getUploadUrl.mutate(
      { fileName: photo.name, fileType: photo.type, fileSize: photo.size },
      { signal },
    );
    const blob = await (await fetch(photo.uri)).blob();
    // The upload's Content-Type comes from the blob, and must match the presigned URL's
    const body = photo.type === blob.type ? blob : blob.slice(0, blob.size, photo.type);
    const response = await fetch(fileUrl, { method: 'PUT', body, signal });
    if (!response.ok) {
      throw new StorageAnsweredError(`The storage answered ${response.status}`);
    }
    return key;
  },
});

// authStore can't import this file, which imports it
setOutboxEraser(() => useOutbox.getState().eraseAll());
