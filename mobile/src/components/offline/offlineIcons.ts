import { type IconName, icons } from '@/components/ui';
import { type OutboxState } from '@/lib/offline/types';

export const CLOCK_ICON: IconName = { ios: 'clock', android: 'schedule' };
export const NOT_HERE_ICON: IconName = { ios: 'icloud.and.arrow.down', android: 'cloud_download' };

/** Beside the state's words, never instead of them. */
export const STATE_ICONS: Record<OutboxState, IconName> = {
  waiting: CLOCK_ICON,
  sending: { ios: 'arrow.triangle.2.circlepath', android: 'sync' },
  unconfirmed: icons.infoOutline,
  refused: icons.error,
};
