import { onlineManager } from '@tanstack/react-query';
import { isToday } from 'date-fns';
import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';

import { getDeviceLocale } from '@/i18n';
import { formatDate } from '@/lib/dates';

import { usePhoneState } from './phoneState';

/** The phone reports no internet (`isOffline`). Unknown counts as online. */
export const useIsOffline = () => usePhoneState((state) => state.offline);

/**
 * No network at all: what needs the server is off. Not `useIsOffline`, which is also true on a
 * network that blocks Android's internet check but reaches our server: there things still work.
 */
export const useHasNoConnection = () =>
  useSyncExternalStore(
    (onChange) => onlineManager.subscribe(onChange),
    () => !onlineManager.isOnline(),
  );

const formatTime = (date: Date) =>
  new Intl.DateTimeFormat(getDeviceLocale(), { hour: '2-digit', minute: '2-digit' }).format(date);

/**
 * "Updated today at 14:30", for a screen showing saved data offline, or online after a refresh
 * failed (`failed`: the query's `isError`): old amounts never pass for current ones. Else null.
 */
export const useUpdatedLabel = (
  dataUpdatedAt: number | undefined,
  failed = false,
): string | null => {
  const { t } = useTranslation();
  const offline = useIsOffline();

  // React Query's 0 is "never"
  if ((!offline && !failed) || !dataUpdatedAt) {
    return null;
  }

  const at = new Date(dataUpdatedAt);
  const time = formatTime(at);
  return isToday(at)
    ? t('offline.updated_today', { time })
    : t('offline.updated_on', { date: formatDate(at), time });
};
