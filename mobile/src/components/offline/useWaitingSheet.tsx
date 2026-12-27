import { router } from 'expo-router';
import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { toast } from '@/components/ui';
import { confirmAction } from '@/lib/dialogs';
import { haptics } from '@/lib/haptics';
import { useOutbox } from '@/lib/offline/useOutbox';

import { WaitingItemSheet } from './WaitingItemSheet';
import { deleteWaiting, sendWithoutPhoto } from './waitingActions';

/**
 * A waiting item's sheet with everything it can do, for each screen that lists them: `open(key)`
 * from a row, and `sheet` rendered once. It follows the item live and closes once it is sent.
 */
export const useWaitingSheet = () => {
  const { t } = useTranslation();
  const [openKey, setOpenKey] = useState<string | null>(null);
  const item = useOutbox((state) => state.items.find(({ key }) => openKey === key)) ?? null;
  const close = () => setOpenKey(null);
  const question = useRef(false);
  const isPayment = 'payment' === item?.kind;

  const onFailed = () => toast.error(t('common.something_went_wrong'));
  const onTooLate = () => {
    close();
    toast.info(isPayment ? t('offline.sheet_check_title_payment') : t('offline.sheet_check_title'));
  };
  const onAlreadySent = () => {
    close();
    toast.info(isPayment ? t('offline.already_sent_payment') : t('offline.already_sent'));
  };

  const onEdit = () => {
    if (!item) {
      return;
    }
    close();
    // The form holds the item while it is open
    router.push({
      pathname: isPayment ? '/settle-up' : '/add',
      params: { waitingKey: item.key },
    });
  };

  const onDelete = () => {
    if (!item) {
      return;
    }
    haptics.warning();
    deleteWaiting(item, {
      outbox: useOutbox.getState(),
      ask: (answers) =>
        confirmAction({
          destructive: true,
          title: isPayment ? t('offline.delete_title_payment') : t('offline.delete_title'),
          message: isPayment ? t('offline.delete_message_payment') : t('offline.delete_message'),
          confirmLabel: t('offline.delete'),
          cancelLabel: t('common.cancel'),
          ...answers,
        }),
      question,
      onTooLate,
      onAlreadySent,
      onFailed,
    });
  };

  const onRetry = () => {
    if (item) {
      close();
      useOutbox.getState().retry(item.key).catch(onFailed);
    }
  };

  const onRemovePhoto = () => {
    if (item) {
      close();
      void sendWithoutPhoto(item, { outbox: useOutbox.getState(), onAlreadySent, onFailed });
    }
  };

  const sheet = (
    <WaitingItemSheet
      item={item}
      onClose={close}
      onEdit={onEdit}
      onDelete={onDelete}
      onRetry={onRetry}
      onRemovePhoto={onRemovePhoto}
    />
  );

  return { open: setOpenKey, sheet };
};
