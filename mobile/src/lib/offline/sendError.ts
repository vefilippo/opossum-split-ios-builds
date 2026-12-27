/** What a failed send means for the item: try again, ask the server again, or tell the person. */
import { TRPCClientError } from '@trpc/client';

import { type RefusalCode } from './types';

export type SendFailure =
  { kind: 'retry' | 'unconfirmed' | 'signedOut' } | { kind: 'refused'; code: RefusalCode };

/** The app's copy of the photo is gone, so uploading it can never work. */
export class PhotoMissingError extends Error {}

/** The photo storage was reached, and said no. */
export class StorageAnsweredError extends Error {}

/** Nobody is signed in, or someone else is: the item must not be sent as them. */
export class SignedOutError extends Error {}

/** The server's own texts (src/server/api), which the app can't import; the test compares them. */
export const SERVER_MESSAGES = {
  notMember: 'Not a group member',
  archived: 'This group is archived. Unarchive it to make changes.',
  peopleChanged: 'Only group members',
  unknownPeople: 'You can only add people you know. Add them by email first.',
  fxRequired: 'fx_required',
  fxTargetChanged: 'fx_target_changed',
  fxRateNeeded: 'fx_rate_needed',
  fxUnavailable: 'fx_unavailable',
  /** Sent after looking the key up once more: the item is not saved. */
  createFailed: 'Failed to create expense',
};

const refusalCode = (message: string): RefusalCode => {
  switch (message) {
    case SERVER_MESSAGES.notMember:
      return 'not_member';
    case SERVER_MESSAGES.archived:
      return 'archived';
    case SERVER_MESSAGES.unknownPeople:
      return 'people_changed';
    case SERVER_MESSAGES.fxRequired:
    case SERVER_MESSAGES.fxTargetChanged:
      return 'currency_changed';
    case SERVER_MESSAGES.fxRateNeeded:
      return 'rate_needed';
    default:
      return message.startsWith(SERVER_MESSAGES.peopleChanged) ? 'people_changed' : 'other';
  }
};

/** The status of our server's own errors, the only ones that carry one in `data`. */
const serverStatus = (error: unknown) => {
  const data: unknown = error instanceof TRPCClientError ? error.data : undefined;
  const status = (data as { httpStatus?: unknown } | null | undefined)?.httpStatus;
  return 'number' === typeof status ? status : undefined;
};

export const classifySendError = (error: unknown): SendFailure => {
  if (error instanceof SignedOutError) {
    return { kind: 'signedOut' };
  }
  // No reply, a Wi-Fi sign-in page or a proxy says nothing about whether the item was saved, and
  // neither does a fault that kept the server from looking
  const status = serverStatus(error);
  if (
    !(error instanceof Error) ||
    undefined === status ||
    502 === status ||
    504 === status ||
    (500 === status && SERVER_MESSAGES.createFailed !== error.message)
  ) {
    return { kind: 'unconfirmed' };
  }
  if (401 === status) {
    return { kind: 'signedOut' };
  }
  if (
    500 <= status ||
    429 === status ||
    409 === status ||
    SERVER_MESSAGES.fxUnavailable === error.message
  ) {
    return { kind: 'retry' };
  }
  return { kind: 'refused', code: refusalCode(error.message) };
};

/**
 * Whether the connection is to blame: nothing came back, or a page that isn't from our server
 * reports no error (a Wi-Fi sign-in page). A server or proxy that does is answering.
 */
export const gotNoAnswer = (error: unknown) => {
  if (
    undefined !== serverStatus(error) ||
    error instanceof PhotoMissingError ||
    error instanceof StorageAnsweredError
  ) {
    return false;
  }
  const response: unknown = error instanceof TRPCClientError ? error.meta?.response : undefined;
  const status = (response as { status?: number } | undefined)?.status;
  return undefined === status || 400 > status;
};

/** `classifySendError` for the photo, which goes first: when it fails, the item itself was never sent. */
export const classifyUploadError = (error: unknown): SendFailure => {
  if (error instanceof PhotoMissingError) {
    return { kind: 'refused', code: 'photo' };
  }
  const failure = classifySendError(error);
  switch (failure.kind) {
    case 'refused':
      return { kind: 'refused', code: 'photo' };
    case 'unconfirmed':
      return { kind: 'retry' };
    default:
      return failure;
  }
};
