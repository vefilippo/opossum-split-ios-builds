import { useAuthStore } from '@/store/authStore';

import { setBackgroundSending } from './backgroundSwitch';
import { runInBackground } from './backgroundWork';
import { useOutbox } from './useOutbox';

/** Android stops the run after 10 minutes. Stopping first is safe: every item is on disk. */
const LONGEST_RUN_MS = 9 * 60_000;

/** Sends what waits. The app may be open behind, or may have been started just for this. */
export const sendInBackground = () =>
  runInBackground({
    hydrate: () => useAuthStore.getState().hydrate(),
    signedInAs: () => useAuthStore.getState().user?.id ?? null,
    load: (userId) => useOutbox.getState().load(userId),
    flush: () => useOutbox.getState().flush('background'),
    items: () => useOutbox.getState().items,
    sessionSettled: () => useAuthStore.getState().settled(),
    stopSending: () => setBackgroundSending(false),
    deadline: () => {
      let timer: ReturnType<typeof setTimeout>;
      const reached = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Sending took too long')), LONGEST_RUN_MS);
      });
      return { reached, cancel: () => clearTimeout(timer) };
    },
  });
