import { createInTurn } from '@/lib/inTurn';

import { registerBackgroundSend, unregisterBackgroundSend } from './backgroundSend';

const inTurn = createInTurn();

/** On only while items wait. One change at a time, so the last one asked for is what holds. */
export const setBackgroundSending = (on: boolean) =>
  inTurn(on ? registerBackgroundSend : unregisterBackgroundSend);
