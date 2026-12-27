import { type TFunction } from 'i18next';

/**
 * What the share sheet gets for a group invite: the B1 text "Join {group} on Opossum Split: {url}"
 * (droid.share_text). Android shares only that message; iOS also passes the link, which it shows
 * as a preview.
 */
export const inviteShareContent = (
  group: { name: string },
  url: string,
  t: TFunction,
  os: 'ios' | 'android' | 'web',
): { title: string; message: string; url?: string } => {
  const title = String(t('groups.invite_title', { name: group.name }));
  const message = String(t('droid.share_text', { group: group.name, url }));
  return 'ios' === os ? { title, message, url } : { title, message };
};
