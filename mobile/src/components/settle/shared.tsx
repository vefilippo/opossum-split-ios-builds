import { onlineManager } from '@tanstack/react-query';
import { type Href, router } from 'expo-router';
import { type TFunction } from 'i18next';
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { create } from 'zustand';

import { toFixedNumber } from '~/utils/numbers';

import { afterFailedSave } from '@/components/add-expense/saveOutcome';
import { Button, Icon, ModalHeader, Text, icons, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { showMessage } from '@/lib/dialogs';
import { parseMoneyInput } from '@/lib/money';
import { goBackOr } from '@/lib/navigation';
import { AlreadySentError } from '@/lib/offline/outboxState';
import { type NewItem } from '@/lib/offline/types';
import { useOutbox } from '@/lib/offline/useOutbox';
import { runGuarded } from '@/lib/submitGuard';
import { useSubmitGuard } from '@/lib/useSubmitGuard';
import { layout, spacing } from '@/theme/tokens';

import { PaymentRefusedError, createPaymentSave } from './savePayment';

/** The amount field's text for a balance in cents, e.g. `1250` → `12.5`. */
export const toAmountInput = (cents: number) => toFixedNumber(Math.abs(cents)).toString();

/**
 * Validates what was typed. `value` is in major units (e.g. 12.5): the expense mutations take
 * amounts like the web's forms do, and the server stores them as cents.
 */
export const readAmount = (text: string) => {
  const cents = parseMoneyInput(text);
  return null === cents ? null : toFixedNumber(cents);
};

export interface SettleHeaderProps {
  /** The sheet's title for this step. */
  title: string;
  /** Goes to the previous step; without it the left button closes the sheet. */
  onBack?: () => void;
  /** The amount step: what the Save button under it does. */
  save?: { onPress: () => void; loading: boolean; disabled?: boolean; label?: string };
}

/**
 * The current step's title, with Close or Back, and what the sheet's Save button does in it.
 */
export const SettleHeader: React.FC<SettleHeaderProps> = (props) =>
  'android' === Platform.OS ? <SheetTitle {...props} /> : <NativeSettleHeader {...props} />;

/**
 * Settle up is a bottom sheet (B1 call 13, E1), where Save is the primary button under the amount.
 * Android has no top bar: the step's title sits in the sheet, with a back arrow between steps.
 */
export const useSettleFooter = create<{ save: SettleHeaderProps['save'] | null }>(() => ({
  save: null,
}));

const useFooterSave = (save: SettleHeaderProps['save']) => {
  useEffect(() => {
    useSettleFooter.setState({ save: save ?? null });
  }, [save]);
  useEffect(() => () => useSettleFooter.setState({ save: null }), []);
};

const SheetTitle: React.FC<SettleHeaderProps> = ({ title, onBack, save }) => {
  const { t } = useTranslation();
  useFooterSave(save);

  return (
    <View style={styles.sheetTitle}>
      {onBack ? (
        <Pressable
          onPress={onBack}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
        >
          <Icon name={icons.chevronLeft} size={24} />
        </Pressable>
      ) : null}
      <Text variant="title2" weight="bold" accessibilityRole="header">
        {title}
      </Text>
    </View>
  );
};

/**
 * The sheet's primary button repeating the amount ("Registra 36,32 €"), on Android with Cancel
 * under it: iPhone closes the sheet with the ✕ in its header.
 */
export const SettleFooter: React.FC<{ keyboardInset?: number }> = ({ keyboardInset = 0 }) => {
  const { t } = useTranslation();
  const save = useSettleFooter((s) => s.save);

  // Above the keyboard while the amount is typed
  return (
    <View style={[styles.footer, { marginBottom: keyboardInset }]}>
      {save ? (
        <Button
          title={save.label ?? t('balances.settle.save')}
          size="large"
          onPress={save.onPress}
          loading={save.loading}
          disabled={save.disabled}
        />
      ) : null}
      {'android' === Platform.OS ? (
        <Button title={t('fx.settle.cancel')} variant="plain" onPress={() => goBackOr()} />
      ) : null}
    </View>
  );
};

const NativeSettleHeader: React.FC<SettleHeaderProps> = ({ title, onBack, save }) => {
  const { t } = useTranslation();
  useFooterSave(save);

  return (
    <ModalHeader
      title={title}
      onBack={onBack}
      onCancel={() => goBackOr()}
      cancelLabel={t('balances.settle.close')}
    />
  );
};

/** "Balances changed…": shown above the choice that was dropped. */
export const Notice: React.FC<{ children: string }> = ({ children }) => (
  <Text variant="footnote" color="negative" style={styles.notice} accessibilityRole="alert">
    {children}
  </Text>
);

/**
 * The server's reason for a refusal, its codes for a conversion in words. Any other error is the
 * app's own, in English and not for the person.
 */
const failureText = (error: unknown, t: TFunction) => {
  if (!(error instanceof PaymentRefusedError)) {
    return t('balances.settle.save_failed');
  }
  return 'currency_changed' === error.code || 'rate_needed' === error.code
    ? t(`offline.refused.${error.code}.title`)
    : error.message || t('balances.settle.save_failed');
};

/**
 * Runs a settle-up save: `prepare` validates and returns the payment, or null when it isn't ready
 * (e.g. after an alert). It goes through the outbox, so with no signal it waits on the phone; then
 * the sheet closes. Guarded so a second tap before the next render is ignored. Any failure shows
 * the error and makes Save work again, but a payment that was recorded is never recorded twice.
 * `fallback` is shown instead when the sheet was opened without anything to go back to (e.g. from
 * a link). Refused after the sheet was closed, it is kept in the waiting list to be fixed. With
 * `waitingKey` it replaces that waiting payment; the caller holds it.
 */
export const useSettleUpSave = ({
  fallback,
  waitingKey,
}: {
  fallback: Href;
  waitingKey?: string;
}) => {
  const { t } = useTranslation();
  const utils = api.useUtils();
  const submitGuard = useSubmitGuard();
  const [payment] = useState(createPaymentSave);
  const [saving, setSaving] = useState(false);
  const isOpen = useRef(false);

  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);

  const refresh = () => {
    utils.user.invalidate().catch(console.error);
    utils.group.invalidate().catch(console.error);
  };

  const record = async (item: NewItem) => {
    const { saveNew, replace } = useOutbox.getState();
    if (undefined === waitingKey) {
      // What React Query goes by, as it is now: some networks only look offline to Android
      return saveNew(item, {
        online: onlineManager.isOnline(),
        isFormOpen: () => isOpen.current,
      });
    }
    await replace(waitingKey, item);
    return 'waiting' as const;
  };

  const save = (prepare: () => NewItem | null) =>
    void runGuarded(
      submitGuard,
      async () => {
        const outcome = await payment.save(async () => {
          const item = prepare();
          if (!item) {
            return null;
          }
          setSaving(true);
          return record(item);
        });
        if (!outcome) {
          return false;
        }

        // An edited payment is opened from the list that "View" would go to
        const view =
          undefined === waitingKey
            ? { label: t('offline.view'), onPress: () => router.push('/waiting') }
            : undefined;

        if ('saved' === outcome) {
          refresh();
          // Plays the success haptic.
          toast.success(t('balances.settle.saved'));
        } else {
          const text = 'refused' === outcome ? 'offline.fix_payment' : 'offline.saved_here_payment';
          toast.info(t(text), view);
        }
        // It may have been closed while the server was answering
        if (isOpen.current) {
          goBackOr(fallback);
        }
        return true;
      },
      (error) => {
        if (payment.isRecorded()) {
          // Only closing failed: an error would make the person enter the payment again
          console.error(error);
          return;
        }
        if (error instanceof AlreadySentError) {
          // It was sent as it was before: the changes are lost, and entering it again would be a
          // second payment, so the person has to read this
          refresh();
          showMessage(
            t('balances.friend.settle_up'),
            t('offline.edit_too_late_payment'),
            t('common.ok'),
            () => {
              if (isOpen.current) {
                goBackOr(fallback);
              }
            },
          );
          return;
        }
        if (!(error instanceof PaymentRefusedError)) {
          console.warn('Could not record the payment:', error);
        } else {
          // The group or its currency changed since the sheet loaded them
          refresh();
        }
        const { next } = afterFailedSave(error, isOpen.current, undefined !== waitingKey);
        if ('changesNotSaved' === next) {
          toast.info(t('offline.changes_not_saved_payment'), {
            label: t('offline.view'),
            // The list may be what is on screen
            onPress: () => router.navigate('/waiting'),
          });
          return;
        }
        toast.error(failureText(error, t));
      },
    ).then((closed) => closed || setSaving(false));

  return { save, saving };
};

const styles = StyleSheet.create({
  sheetTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingHorizontal: spacing[4],
    paddingTop: spacing[4],
    paddingBottom: spacing[3],
  },
  footer: {
    gap: spacing[1],
    paddingHorizontal: spacing[4],
    paddingTop: spacing[2],
    paddingBottom: spacing[4],
  },
  notice: {
    paddingHorizontal: layout.sectionMargin + layout.rowPadding,
    paddingBottom: spacing[2],
  },
});
