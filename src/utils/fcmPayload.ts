/**
 * Firebase Cloud Messaging (HTTP v1) for the Android app's own receiver (B3a). Data-only
 * messages: the receiver draws the notification from these fields as they are, so Android never
 * draws one by itself. Reading Firebase's answer decides whether a token is forgotten.
 */
import type { PushNote } from '~/server/push/pushNotes';

export const buildFcmMessage = (token: string, note: PushNote) => ({
  message: {
    token,
    android: { priority: 'HIGH' },
    data: {
      channel: note.channel,
      channelName: note.channelName,
      title: note.title,
      body: note.body,
      publicText: note.publicText,
      initials: note.initials,
      groupKey: note.groupKey,
      url: note.url,
      actions: JSON.stringify(note.actions),
    },
  },
});

export type FcmResult = 'ok' | 'unregistered' | 'retry';

type FcmErrorBody = {
  error?: { message?: string; details?: { errorCode?: string }[] };
} | null;

/**
 * `unregistered`: the app is gone from that phone (or the token was never valid), so the token is
 * forgotten. Anything else that failed is `retry`: never delete a token for our own mistake.
 */
export const readFcmResult = (status: number, body: unknown): FcmResult => {
  if (200 <= status && 300 > status) {
    return 'ok';
  }
  const error = (body as FcmErrorBody)?.error;
  const codes = (error?.details ?? []).map((detail) => detail.errorCode);
  if (codes.includes('UNREGISTERED')) {
    return 'unregistered';
  }
  if (codes.includes('INVALID_ARGUMENT') && /registration token/i.test(error?.message ?? '')) {
    return 'unregistered';
  }
  return 'retry';
};
