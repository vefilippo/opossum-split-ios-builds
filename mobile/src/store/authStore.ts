import { setWidgetSession } from '../../modules/opossum-widget';
import { signOutSession } from '@/lib/authApi';
import {
  clearExports,
  clearImages,
  clearPickedPhotos,
  clearStoredAnswers,
} from '@/lib/clearCaches';
import { setBackgroundSending } from '@/lib/offline/backgroundSwitch';
import { eraseOfflineFiles, textFiles } from '@/lib/offline/files';
import { eraseSavedData } from '@/lib/offline/savedData';
import {
  allowNotifications,
  forgetRegisteredPushToken,
  getRegisteredPushToken,
  stopNotifications,
} from '@/lib/push';
import { runAll } from '@/lib/runAll';
import { storage } from '@/lib/storage';
import { startWhatsNewFresh } from '@/lib/whatsNew';
import { useRecentCurrencies } from '@/store/recentCurrencies';
import { clearAddExpenseUser } from '@/store/userState';
import { clearShortcuts } from '@/lib/useShortcuts';

import { createAuthStore } from './session';

/** Until the outbox is loaded there is nothing in memory, and its files go with the folder. */
let eraseOutbox = async () => {};

/** The outbox hands over its `eraseAll` as it loads: importing it here would be a circle. */
export const setOutboxEraser = (erase: () => Promise<void>) => {
  eraseOutbox = erase;
};

export const useAuthStore = createAuthStore({
  storage,
  files: textFiles,
  now: Date.now,
  revoke: signOutSession,
  pushToken: { get: getRegisteredPushToken, forget: forgetRegisteredPushToken },
  forgetPerson: () =>
    runAll([
      clearAddExpenseUser,
      () => useRecentCurrencies.getState().clear(),
      // The home-screen widgets show this person's money: back to "Accedi" (B3b)
      () => setWidgetSession(null),
      // The app icon's "Add to <group>" shortcut names a group: never show it to the next account
      clearShortcuts,
      // Offline, the server keeps sending them until it hears of the sign-out
      stopNotifications,
      clearPickedPhotos,
      clearExports,
      clearStoredAnswers,
      clearImages,
    ]),
  eraseSavedData,
  eraseOutbox: () => eraseOutbox(),
  eraseOfflineFiles,
  stopBackgroundSending: () => setBackgroundSending(false),
  onSignedIn: startWhatsNewFresh,
});

// Whenever there is a session, also one read again after a start that couldn't, or without a screen
useAuthStore.subscribe(({ token }, before) => {
  if (token && token !== before.token) {
    allowNotifications().catch(console.warn);
  }
});

/** The current token, for non-React code such as the tRPC link. */
export const getAuthToken = () => useAuthStore.getState().token;
