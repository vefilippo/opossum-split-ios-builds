import { onlineManager } from '@tanstack/react-query';
import { useNavigationContainerRef } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { api } from '@/lib/api';
import { setBackgroundSending } from '@/lib/offline/backgroundSwitch';
import { deleteStrayPhotos, textFiles } from '@/lib/offline/files';
import { readLeftovers } from '@/lib/offline/leftovers';
import { createSendWaiting } from '@/lib/offline/sendWaiting';
import { clearStrayPhotos, isAddFormOpen } from '@/lib/offline/strayPhotos';
import { useOutbox } from '@/lib/offline/useOutbox';
import { useAuthStore } from '@/store/authStore';

const TRY_EVERY_MS = 30_000;

/** Once per start of the app, whoever signs in after. */
let photosCleared = false;

/**
 * Sends waiting expenses while the app is open: on opening, when it returns to the front, when the
 * connection does, and every 30 seconds while something waits. Mount once, inside ApiProvider.
 */
export const useSendWaiting = () => {
  const utils = api.useUtils();
  const token = useAuthStore((state) => state.token);
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const status = useAuthStore((state) => state.status);
  const learnUser = useAuthStore((state) => state.learnUser);
  const revokePending = useAuthStore((state) => state.revokePending);
  const navigation = useNavigationContainerRef();

  // Rare: the saved session is fine but its person can't be read. Until the server says who it is
  // nothing waiting is loaded or sent, as it may be someone else's.
  const { data: me } = api.user.me.useQuery(undefined, {
    enabled: null !== token && null === userId,
  });
  useEffect(() => {
    if (me && null !== token && null === userId) {
      void learnUser(token, me);
    }
  }, [learnUser, me, token, userId]);

  // Sign-outs the server hasn't heard about: at the start and when the connection returns
  useEffect(() => {
    if ('loading' === status) {
      return;
    }
    const revoke = () => {
      if (onlineManager.isOnline()) {
        void revokePending();
      }
    };
    revoke();
    return onlineManager.subscribe(revoke);
  }, [revokePending, status]);

  useEffect(() => {
    if (null === token || null === userId) {
      return;
    }

    const sending = createSendWaiting({
      outbox: {
        items: () => useOutbox.getState().items,
        onItems: (listener) =>
          useOutbox.subscribe((state, before) => {
            if (state.items !== before.items) {
              listener(state.items, before.items);
            }
          }),
        load: () => useOutbox.getState().load(userId),
        flush: (trigger) => useOutbox.getState().flush(trigger),
      },
      isCurrent: () => token === useAuthStore.getState().token,
      isInFront: () => 'active' === AppState.currentState,
      refresh: () => {
        void utils.user.invalidate();
        void utils.group.invalidate();
        void utils.recurring.invalidate();
      },
      setBackgroundSending: (on) => void setBackgroundSending(on),
      later: (run, ms) => {
        const timer = setTimeout(run, ms);
        return () => clearTimeout(timer);
      },
    });

    void sending.send('open');
    // Also called when only the internet is back on the same network (followNetwork.ts)
    const unsubscribe = onlineManager.subscribe(() => {
      if (onlineManager.isOnline()) {
        void sending.send('online');
      }
    });
    const subscription = AppState.addEventListener('change', (state) => {
      if ('active' === state) {
        void sending.send('open');
      } else if ('background' === state) {
        sending.leave();
      }
    });
    const timer = setInterval(() => void sending.tick(), TRY_EVERY_MS);
    return () => {
      sending.stop();
      unsubscribe();
      subscription.remove();
      clearInterval(timer);
    };
  }, [token, userId, utils]);

  useEffect(() => {
    if (null === userId || photosCleared) {
      return;
    }
    const clear = async () => {
      if (photosCleared) {
        return;
      }
      photosCleared = true;
      photosCleared = await clearStrayPhotos({
        readLeftovers: () => readLeftovers(textFiles),
        // Not ready yet: a shortcut may be about to open the form
        formOpen: () => !navigation.isReady() || isAddFormOpen(navigation.getRootState()),
        deleteStrayPhotos,
      });
    };
    const run = () => void clear().catch(console.warn);
    run();
    // Put off: try again as screens change
    return navigation.addListener('state', run);
  }, [navigation, userId]);
};
