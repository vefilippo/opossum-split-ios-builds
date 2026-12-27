import { onlineManager } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState } from 'react-native';

import { MAX_AMOUNT_CENTS, isAmountWithinLimit, toUIString } from '~/utils/numbers';
import { InvalidExpenseError, SETTLEMENT_PARTIES_MESSAGE } from '~/utils/splits';

import { toast } from '@/components/ui';
import { api } from '@/lib/api';
import { showMessage } from '@/lib/dialogs';
import { goBackOr } from '@/lib/navigation';
import { SERVER_MESSAGES } from '@/lib/offline/sendError';
import { useOutbox } from '@/lib/offline/useOutbox';
import { getErrorMessage, runGuarded } from '@/lib/submitGuard';
import { useSubmitGuard } from '@/lib/useSubmitGuard';
import {
  NO_PAYER_MESSAGE,
  getExpenseToSave,
  getFxTarget,
  isCurrentForm,
  useAddExpenseStore,
} from '@/store/addExpenseStore';
import { useRecentCurrencies } from '@/store/recentCurrencies';

import { toNewItem } from './draft';
import { offerPushAfterExpense } from './offerPush';
import { type HeldItem, rateBlocker, useSplitReview } from './offlineForm';
import { useReceiptPhoto } from './ReceiptRow';
import { afterFailedSave, afterRefusal, isInOutbox } from './saveOutcome';
import { type SaveProblem, getSaveProblem } from './saveValidation';
import { useGroupPicker } from './GroupPickerSheet';
import { rememberShortcutGroup } from '@/lib/useShortcuts';

import { appFxKey, formatFxDay } from '@/lib/fx/text';
import { useFxStatus } from '@/lib/fx/useFxStatus';

import { fxDayOf } from './fxPreview';
import { freshCurrencyPatch, fxRequiredPatch } from './saveBlock';
import { buildExpenseRequest } from './payload';
import { getDeviceTimeZone } from './timeZone';
import { useIsRateLater } from './useIsRateLater';

type FocusableField = Exclude<Extract<SaveProblem, { field: string }>['field'], 'payers'>;

/**
 * Saves the form: a new expense through the outbox, which sends it once and keeps it when there is
 * no answer; an edit with `group.addOrEditExpense` or `user.addOrEditExpense`. Then refreshes what
 * shows expenses and balances and closes the form, calling `beforeClose` first. `held` is the
 * waiting item being changed; `isSaving` is the screen's, which may then close without asking: what
 * became of it is said either way. Save is always tappable: when something is missing it explains
 * what in an alert, then calls `onFocusField` with the field to fix.
 */
export const useSaveExpense = (
  expenseId: string | undefined,
  {
    beforeClose,
    onFocusField,
    held,
    setIsSaving,
  }: {
    beforeClose: () => void;
    onFocusField: (field: FocusableField) => void;
    held: HeldItem | null;
    setIsSaving: (isSaving: boolean) => void;
  },
) => {
  const { t, i18n } = useTranslation();
  const utils = api.useUtils();
  const userMutation = api.user.addOrEditExpense.useMutation();
  const groupMutation = api.group.addOrEditExpense.useMutation();
  const rememberCurrency = useRecentCurrencies((s) => s.remember);
  const submitGuard = useSubmitGuard();

  const amount = useAddExpenseStore((s) => s.amount);
  // The same rate query as the form's box (cached), so Save knows whether there is a rate
  const fxCurrency = useAddExpenseStore((s) => s.currency);
  const fxTarget = useAddExpenseStore(getFxTarget);
  const fxDay = fxDayOf(useAddExpenseStore((s) => s.expenseDate));
  const fxStatus = useFxStatus(
    fxCurrency,
    fxTarget,
    fxDay,
    useAddExpenseStore((s) => s.fxManualRate),
  );
  const isRateLater = useIsRateLater(fxCurrency, fxTarget, fxDay);

  // The main currency may have changed on the website while the app was open: read it again when
  // the app comes back and when the server refuses a save for it, keeping the draft.
  const refreshMainCurrency = useCallback(async () => {
    const fresh = await utils.user.me.fetch(undefined, { staleTime: 0 });
    const patch = freshCurrencyPatch(useAddExpenseStore.getState(), fresh.currency);
    if (patch) {
      useAddExpenseStore.setState(patch);
    }
  }, [utils]);

  // The server refused a save for a conversion the form didn't know about: the group's currency
  // or the main currency changed elsewhere. Refresh it so the box shows the new conversion; if
  // nothing changed since what was sent, say the save failed rather than doing nothing.
  const recoverFromFxRequired = useCallback(
    async (sentTarget: string, formGeneration: number) => {
      const { group } = useAddExpenseStore.getState();
      const [me, groupDetails] = await Promise.all([
        utils.user.me.fetch(undefined, { staleTime: 0 }),
        group ? utils.group.getGroupDetails.fetch({ groupId: group.id }, { staleTime: 0 }) : null,
      ]);
      // Closed meanwhile: another form may be open by now
      if (!isCurrentForm(formGeneration)) {
        return;
      }
      const patch = fxRequiredPatch(useAddExpenseStore.getState(), {
        userCurrency: me.currency,
        groupCurrency: groupDetails?.defaultCurrency,
      });
      if (patch) {
        useAddExpenseStore.setState(patch);
      }
      if (sentTarget === getFxTarget(useAddExpenseStore.getState())) {
        throw new Error('fx_required');
      }
    },
    [utils],
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      if ('active' === next && onlineManager.isOnline()) {
        refreshMainCurrency().catch(console.warn);
      }
    });
    return () => subscription.remove();
  }, [refreshMainCurrency]);

  const isAmountTooLarge = !isAmountWithinLimit(amount);

  const getProblemMessage = (problem: SaveProblem) => {
    switch (problem.reason) {
      case 'no_participants':
        return t('expense.validation.no_participants');
      case 'no_amount':
        return t('expense.validation.no_amount');
      case 'amount_too_large':
        return t('expense.amount_too_large', { max: toUIString(MAX_AMOUNT_CENTS) });
      case 'no_description':
        return t('expense.validation.no_description');
      case 'receipt_uploading':
        return t('expense.validation.receipt_uploading');
      case 'invite_pending':
        return t('expense.validation.invite_pending');
      case 'nobody_in_split':
        return t('expense.validation.nobody_in_split');
      case 'split_mismatch':
        return t('expense.validation.split_mismatch');
      case 'no_payer':
        return t('expense.validation.no_payer');
      case 'payers_mismatch':
        return t('expense.validation.payers_mismatch');
      case 'settlement_parties':
        // The server's message, as the app showed it before when the save was refused.
        return SETTLEMENT_PARTIES_MESSAGE;
    }
  };

  const showProblem = (problem: SaveProblem) => {
    const field = 'field' in problem ? problem.field : undefined;
    showMessage(t('common.cant_save'), getProblemMessage(problem), t('common.ok'), () => {
      if (!field) {
        return;
      }

      if ('split' === field) {
        useAddExpenseStore.getState().actions.setSplitScreenOpen(true);
        return;
      }

      if ('payers' === field) {
        useAddExpenseStore.getState().actions.setPayersScreenOpen(true);
        return;
      }

      // The group or people are picked in a sheet (the Group field)
      if ('participants' === field) {
        useGroupPicker.getState().setOpen(true);
        return;
      }

      onFocusField(field);
    });
  };

  const viewWaiting = {
    label: t('offline.view'),
    // The list may be what is on screen
    onPress: () => router.navigate('/waiting'),
  };

  const leave = (formGeneration: number) => {
    // Left while it was being saved: going back would close the screen under it
    if (isCurrentForm(formGeneration)) {
      beforeClose();
      goBackOr();
    }
  };

  const close = (outcome: 'saved' | 'waiting', formGeneration: number) => {
    if ('saved' === outcome) {
      Promise.all([
        utils.user.invalidate(),
        utils.group.invalidate(),
        utils.recurring.invalidate(),
      ]).catch(console.error);
      toast.success(expenseId ? t('expense.updated') : t('expense.added'));
    } else {
      toast.info(t('offline.saved_here'), viewWaiting);
    }
    leave(formGeneration);

    if ('saved' === outcome && !expenseId) {
      offerPushAfterExpense(t).catch(console.warn);
    }
  };

  /** Says why it wasn't saved. `sent` is the form as it was then. */
  const follow = (
    step: ReturnType<typeof afterRefusal>,
    sent: ReturnType<typeof useAddExpenseStore.getState>,
  ) => {
    switch (step.next) {
      case 'listed':
        toast.info(t('offline.fix_expense'), viewWaiting);
        return;
      case 'notSaved': {
        const title = t('offline.refused.other.title');
        if (expenseId) {
          toast.error(step.reason || title);
        } else {
          // What was typed is gone with the form: this has to be read
          const about = [sent.description, step.reason].filter(Boolean).join('\n');
          showMessage(title, about, t('common.ok'));
        }
        return;
      }
      case 'changesNotSaved':
        toast.info(t('offline.changes_not_saved'), viewWaiting);
        return;
      case 'refreshCurrency':
        // The box follows
        recoverFromFxRequired(getFxTarget(sent), sent.formGeneration).catch(() =>
          toast.error(t('common.something_went_wrong')),
        );
        return;
      case 'tooLate':
        showMessage(t('common.cant_save'), t('offline.edit_too_late'), t('common.ok'), () =>
          leave(sent.formGeneration),
        );
        return;
      case 'say':
        toast.error('key' in step ? t(step.key) : step.message);
    }
  };

  /** What became of the new expense. Null: it is still only in the form, and why was said. */
  const saveNew = async (state: ReturnType<typeof useAddExpenseStore.getState>) => {
    const { currentUser } = state;
    if (!currentUser) {
      return null;
    }
    const item = toNewItem(state, {
      me: currentUser,
      t,
      timeZone: getDeviceTimeZone(),
      photo: useReceiptPhoto.getState().photo,
      now: new Date(),
    });
    const outbox = useOutbox.getState();
    const giveBackPhoto = useReceiptPhoto.getState().handOver();
    setIsSaving(true);
    try {
      if (held) {
        await outbox.replace(held.item.key, item);
        held.done();
        return 'waiting';
      }
      const outcome = await outbox.saveNew(item, {
        online: onlineManager.isOnline(),
        isFormOpen: () => isCurrentForm(state.formGeneration),
      });
      if ('string' === typeof outcome) {
        return outcome;
      }
      if (!isInOutbox(outcome)) {
        giveBackPhoto();
      }
      follow(afterRefusal(outcome, isCurrentForm(state.formGeneration)), state);
    } catch (error) {
      giveBackPhoto();
      console.warn('Could not save the expense on the phone:', error);
      follow(afterFailedSave(error, isCurrentForm(state.formGeneration), !!held), state);
    } finally {
      setIsSaving(false);
    }
    return null;
  };

  const submit = async () => {
    const state = useAddExpenseStore.getState();
    const { paidBy, currency } = state;
    const problem = getSaveProblem(state);
    if (problem) {
      showProblem(problem);
      return false;
    }

    if (!paidBy) {
      return false;
    }

    if (useSplitReview.getState().needed) {
      showMessage(
        t('offline.refused.people_changed.title'),
        t('offline.refused.people_changed.body'),
        t('common.ok'),
        () => state.actions.setSplitScreenOpen(true),
      );
      return false;
    }

    // Another currency needs a rate before saving (0.8): the ECB's, or one typed by hand. A typed
    // rate that isn't one disables Save (the box says why), as on the website.
    const blocker = rateBlocker(fxStatus, { isRateLater, isEdit: !!expenseId });
    if ('invalidRate' === blocker) {
      return false;
    }
    if (blocker) {
      showMessage(
        t('common.cant_save'),
        'loading' === blocker
          ? t('fx.box.loading', { date: formatFxDay(fxDayOf(state.expenseDate), i18n.language) })
          : t(appFxKey(blocker) as never),
        t('common.ok'),
      );
      return false;
    }

    // Who paid what and everyone's amounts, checked like the server checks them (with several
    // payers, each person's share is the one shown on the split screen).
    try {
      getExpenseToSave(state);
    } catch (error) {
      if (error instanceof InvalidExpenseError) {
        const messages: Record<string, string> = {
          [NO_PAYER_MESSAGE]: t('expense.validation.no_payer'),
          'Paid amounts must add up to the expense amount': t('expense.validation.payers_mismatch'),
          'The split does not add up to the expense amount': t('expense.validation.split_mismatch'),
        };
        showMessage(
          t('common.cant_save'),
          messages[error.message] ?? error.message,
          t('common.ok'),
        );
        return false;
      }
      throw error;
    }

    if (expenseId && !onlineManager.isOnline()) {
      showMessage(t('common.cant_save'), t('offline.needs_connection_expense'), t('common.ok'));
      return false;
    }

    rememberCurrency(currency);

    let outcome: 'saved' | 'waiting' = 'saved';
    if (expenseId) {
      const request = buildExpenseRequest(
        state,
        expenseId,
        getDeviceTimeZone(),
        fxDayOf(state.expenseDate),
      );
      setIsSaving(true);
      try {
        if ('groupId' in request) {
          await groupMutation.mutateAsync(request);
        } else {
          await userMutation.mutateAsync(request);
        }
      } finally {
        setIsSaving(false);
      }
    } else {
      const saved = await saveNew(state);
      if (!saved) {
        return false;
      }
      outcome = saved;
    }

    // From here on it is saved: whatever fails must not make Save work again
    try {
      // "Add to <group>" on the app icon follows the group used last (call 25)
      if (state.group) {
        rememberShortcutGroup({ id: state.group.id, name: state.group.name });
      }
      close(outcome, state.formGeneration);
    } catch (error) {
      console.warn('Could not close the form:', error);
    }
    return true;
  };

  // Guarded so a second tap before the next render is ignored. Any failure, from preparing the
  // input to closing the form, shows the error and makes Save work again.
  const save = () => {
    const sent = useAddExpenseStore.getState();
    void runGuarded(submitGuard, submit, (error) => {
      const message = getErrorMessage(error, '');
      const { fxRequired, fxTargetChanged } = SERVER_MESSAGES;
      const isCurrency = fxRequired === message || fxTargetChanged === message;
      const refused = isCurrency ? 'currency_changed' : 'other';
      follow(afterRefusal({ refused, message }, isCurrentForm(sent.formGeneration)), sent);
    });
  };

  return { save, isAmountTooLarge, isRateInvalid: fxStatus.invalid };
};
