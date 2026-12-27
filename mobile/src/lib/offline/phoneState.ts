import { create } from 'zustand';

/** Kept up to date by ApiProvider. Offline here is `isOffline`: what the person is told. */
export const usePhoneState = create<{ offline: boolean }>(() => ({ offline: false }));
