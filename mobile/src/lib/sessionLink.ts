/**
 * What a 401 means: the session that request was sent with is over. One link for every tRPC client
 * of the app (the screens' in api.ts, the outbox's in useOutbox.ts), so sending with the app closed
 * ends a session exactly as a screen does.
 */
import { TRPCClientError, type TRPCLink } from '@trpc/client';
import { type AnyRouter } from '@trpc/server';
import { observable } from '@trpc/server/observable';

export const isUnauthorizedError = (error: unknown) => {
  const data: unknown = error instanceof TRPCClientError ? error.data : undefined;
  const { code, httpStatus } = (data ?? {}) as { code?: unknown; httpStatus?: unknown };
  return 'UNAUTHORIZED' === code || 401 === httpStatus;
};

/**
 * Reports a 401 with the token the request was sent with, and passes the error on. Whether that
 * session is still the current one is decided by `onEnded` (`shouldEnd` in store/session.ts): the
 * answer to an old request can arrive after someone signed in again.
 */
export const endSessionOn401 =
  <Router extends AnyRouter>({
    sentWith,
    onEnded,
  }: {
    sentWith: (op: { context: Record<string, unknown> }) => string | null;
    onEnded: (token: string | null) => void;
  }): TRPCLink<Router> =>
  () =>
  ({ op, next }) =>
    observable((observer) =>
      next(op).subscribe({
        next: (value) => observer.next(value),
        error: (error) => {
          if (isUnauthorizedError(error)) {
            onEnded(sentWith(op));
          }
          observer.error(error);
        },
        complete: () => observer.complete(),
      }),
    );
