import { isNeverLoaded } from './neverLoaded';
import { useSavedDataReady } from './savedData';
import { useIsOffline } from './useUpdatedAt';

/** Whether to show `NotOnPhone` instead of this query's content (false until saved data is read). */
export const useNotOnPhone = (query: { data: unknown; fetchStatus: string; isError: boolean }) => {
  const ready = useSavedDataReady();
  const offline = useIsOffline();
  return ready && isNeverLoaded(query, offline);
};
