/** What is said about the unsent items when someone signs out or deletes their account. */
import { type TFunction } from 'i18next';

import { type EraseQuestion, type Leftovers, questionBeforeSignOut } from '@/lib/offline/leftovers';
import { isLocked } from '@/lib/offline/outboxState';

export type UnsentQuestion = EraseQuestion & {
  /** One was sent without an answer: it may be on the server, where others see it. */
  mayBeSaved: boolean;
};

/** Null when nothing would be erased. */
export const unsentQuestion = (leftovers: Leftovers): UnsentQuestion | null => {
  const question = questionBeforeSignOut(leftovers);
  return question ? { ...question, mayBeSaved: leftovers.items.some(isLocked) } : null;
};

export const signOutText = (t: TFunction, { count, mayBeSaved }: UnsentQuestion) => {
  // Nobody knows how many when they can't be read: say that instead
  if (null === count) {
    return { title: t('offline.sign_out_unknown_title'), message: t('offline.sign_out_unknown') };
  }
  return {
    title: t('offline.sign_out_title', { count }),
    message: mayBeSaved
      ? t('offline.sign_out_maybe_saved', { count })
      : t('offline.sign_out', { count }),
  };
};

/** On the account deletion screens. */
export const deletedWithAccount = (t: TFunction, { count, mayBeSaved }: UnsentQuestion) => {
  if (null === count) {
    return t('offline.delete_account_unknown');
  }
  return mayBeSaved
    ? t('offline.delete_account_maybe_saved', { count })
    : t('offline.delete_account', { count });
};
