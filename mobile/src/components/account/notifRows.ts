/** The Notifications screen's switches (B1 call 22, B3 additions): one per kind, in order. */
import { CHANNELS, type PushChannel } from '@/lib/pushPrefs';

export type NotifRow = {
  channel: PushChannel;
  /** i18n keys */
  title: `droid.notif_${PushChannel}`;
  hint: `droid.notif_${PushChannel}_hint`;
  on: boolean;
  /** Greyed while the phone doesn't allow this app's notifications at all. */
  disabled: boolean;
};

export const notifScreenRows = (muted: PushChannel[], permitted: boolean): NotifRow[] =>
  CHANNELS.map((channel) => ({
    channel,
    title: `droid.notif_${channel}`,
    hint: `droid.notif_${channel}_hint`,
    on: !muted.includes(channel),
    disabled: !permitted,
  }));
