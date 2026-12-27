/** The app's saved data (see savedCache.ts). ApiProvider opens it; signing out erases it. */
import { type QueryClient } from '@tanstack/react-query';
import { create } from 'zustand';

import { textFiles } from './files';
import { createSavedCache } from './savedCache';

export const savedCache = createSavedCache({ files: textFiles, now: Date.now });

const useSavedDataState = create<{ ready: boolean }>(() => ({ ready: false }));

/** True once the signed-in person's saved data, if any, is on screen. */
export const useSavedDataReady = () => useSavedDataState((state) => state.ready);

export const openSavedData = async (client: QueryClient, userId: number | null) => {
  useSavedDataState.setState({ ready: false });
  if (await savedCache.open(client, userId)) {
    useSavedDataState.setState({ ready: true });
  }
};

/** For signing out, however it happens. Works without React and never throws. */
export const eraseSavedData = async () => {
  useSavedDataState.setState({ ready: false });
  await savedCache.erase();
};
