import { onlineManager } from '@tanstack/react-query';
import { type TFunction } from 'i18next';
import { Platform, Share } from 'react-native';

import { toast } from '@/components/ui';
import { API_URL } from '@/lib/config';

import { inviteShareContent } from './inviteText';

/** The web's invite link. The app opens it too, as `opossumsplit://join-group?groupId=…`. */
export const getInviteLink = (publicId: string) =>
  `${API_URL}/join-group?groupId=${encodeURIComponent(publicId)}`;

const copyOnWeb = async (url: string, t: TFunction) => {
  await globalThis.navigator?.clipboard?.writeText(url);
  toast.success(t('groups.link_copied'));
};

/** Opens the share sheet with the group's invite link (copies it on browsers without one). */
export const shareInviteLink = async (group: { name: string; publicId: string }, t: TFunction) => {
  if (!onlineManager.isOnline()) {
    toast.info(t('offline.needs_connection'));
    return;
  }
  const url = getInviteLink(group.publicId);
  const os = 'ios' === Platform.OS ? 'ios' : 'android' === Platform.OS ? 'android' : 'web';
  const content = inviteShareContent(group, url, t, os);

  if ('web' === Platform.OS && !globalThis.navigator?.share) {
    await copyOnWeb(url, t);
    return;
  }

  try {
    await Share.share(content, { dialogTitle: content.title, subject: content.title });
  } catch (error) {
    if ('web' === Platform.OS) {
      // The browser's share sheet was dismissed or isn't allowed here.
      if (error instanceof Error && 'AbortError' === error.name) {
        return;
      }
      await copyOnWeb(url, t);
      return;
    }
    console.warn(error);
  }
};
