/** Errors as the app's tRPC client throws them, for the tests. */
import { TRPCClientError } from '@trpc/client';

export const serverError = (code: string, httpStatus: number, message = code) =>
  TRPCClientError.from({ error: { code: -32600, message, data: { code, httpStatus } } } as never);
