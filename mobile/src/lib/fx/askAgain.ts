import { create } from 'zustand';

/** How often "try again" was tapped: each gives the new request its own time to answer. */
export const useRateRetries = create<{ count: number }>()(() => ({ count: 0 }));

/**
 * Really asks again. A question that was never answered would otherwise only join the request
 * that hangs: React Query replaces a running one only once it has data.
 */
export const askAgain = async (query: {
  cancel: () => Promise<unknown>;
  refetch: () => Promise<unknown>;
}) => {
  useRateRetries.setState(({ count }) => ({ count: count + 1 }));
  await query.cancel();
  await query.refetch();
};
