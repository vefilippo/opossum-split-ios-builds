/** Asks before unsent expenses are erased from this phone. */
import { type TFunction } from 'i18next';

import { confirmAction } from '@/lib/dialogs';
import { type EraseQuestion } from '@/lib/offline/leftovers';

import { type UnsentQuestion, signOutText } from './eraseText';

/** Before signing out. Staying is the safe answer, also by tapping outside. */
export const confirmSignOutAndErase = (
  t: TFunction,
  question: UnsentQuestion,
  onConfirm: () => void,
) =>
  confirmAction({
    ...signOutText(t, question),
    confirmLabel: t('offline.sign_out_go'),
    cancelLabel: t('offline.sign_out_stay'),
    destructive: true,
    onConfirm,
  });

/** Before signing in where someone else left unsent items. False: go back. */
export const confirmEraseOthers =
  (t: TFunction) =>
  ({ count }: EraseQuestion) =>
    new Promise<boolean>((resolve) => {
      confirmAction({
        title: t('offline.other_title'),
        message: null === count ? t('offline.other_unknown') : t('offline.other', { count }),
        confirmLabel: t('offline.other_go'),
        cancelLabel: t('offline.other_back'),
        destructive: true,
        onConfirm: () => resolve(true),
        onCancel: () => resolve(false),
      });
    });
