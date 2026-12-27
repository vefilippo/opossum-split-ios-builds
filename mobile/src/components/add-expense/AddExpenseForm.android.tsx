import { SplitType } from '@prisma/client';
import { formatMoney } from '@/lib/money';
import React, { type RefObject, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, type TextInputInstance } from 'react-native';

import { toInteger } from '~/utils/numbers';
import { getPayersDifference } from '~/utils/payerDraft';

import { CurrencySheet, Section, Text, rowInset } from '@/components/ui';
import { translateDefaultSplitNote } from '@/i18n/shared';
import { useFxStatus } from '@/lib/fx/useFxStatus';
import {
  getFxTarget,
  hasNoPayer,
  isSplitWaitingForInvite,
  useAddExpenseStore,
} from '@/store/addExpenseStore';
import { useRecentCurrencies } from '@/store/recentCurrencies';
import { spacing } from '@/theme/tokens';

import { DETAIL_ICON_SIZE, DateRow, RepeatRow, useRepeatFooter } from './DetailRows';
import { DroidAmountField, WhatForField } from './DroidFields';
import { FxBox } from './FxBox';
import { fxDayOf } from './fxPreview';
import { fxBoxKey, pickExpenseCurrency } from './fxReset';
import { GroupField } from './GroupField';
import { GroupPickerSheet } from './GroupPickerSheet';
import { PayersSheet } from './PayersSheet';
import { ReceiptRow } from './ReceiptRow';
import { ForYouLine, SharesList, SplitSummaryRow, WhoPaidSheet } from './WhoPaid';

const DETAIL_INSET = rowInset(DETAIL_ICON_SIZE);

/**
 * The Android add/edit expense form, in the approved B1 order (call 9): the amount and its
 * conversion, what for, the group or people, date / repeat / receipt, then who paid and how it's
 * split. iOS keeps AddExpenseForm.tsx.
 */
export const AddExpenseForm: React.FC<{
  expenseId: string | undefined;
  isAmountTooLarge: boolean;
  amountRef?: RefObject<TextInputInstance | null>;
  descriptionRef?: RefObject<TextInputInstance | null>;
}> = ({ expenseId, isAmountTooLarge, amountRef, descriptionRef }) => {
  const { t } = useTranslation();
  const [currencyOpen, setCurrencyOpen] = useState(false);

  const participants = useAddExpenseStore((s) => s.participants);
  const group = useAddExpenseStore((s) => s.group);
  const currency = useAddExpenseStore((s) => s.currency);
  const defaultSplitHint = useAddExpenseStore((s) => s.defaultSplitHint);
  const splitType = useAddExpenseStore((s) => s.splitType);
  const isWaitingForInvite = useAddExpenseStore(isSplitWaitingForInvite);
  const payers = useAddExpenseStore((s) => s.payers);
  const amount = useAddExpenseStore((s) => s.amount);
  const noPayer = useAddExpenseStore(hasNoPayer);
  const preferredCurrency = useAddExpenseStore((s) => s.preferredCurrency);
  const recentCurrencies = useRecentCurrencies((s) => s.recent);
  const rememberCurrency = useRecentCurrencies((s) => s.remember);
  const repeatFooter = useRepeatFooter();
  const expenseDate = useAddExpenseStore((s) => s.expenseDate);
  const fxManualRate = useAddExpenseStore((s) => s.fxManualRate);
  const setFxManualRate = useAddExpenseStore((s) => s.actions.setFxManualRate);
  const fxTarget = useAddExpenseStore(getFxTarget);
  const fxDay = fxDayOf(expenseDate);
  const fxStatus = useFxStatus(currency, fxTarget, fxDay, fxManualRate);

  const onChangeCurrency = (code: string) => {
    pickExpenseCurrency(code);
    rememberCurrency(code);
  };
  const pinnedCurrency = group
    ? { code: group.defaultCurrency, kind: 'group' as const }
    : preferredCurrency
      ? { code: preferredCurrency, kind: 'main' as const }
      : undefined;

  const defaultSplitNote = defaultSplitHint
    ? (translateDefaultSplitNote(
        t,
        defaultSplitHint,
        participants
          .filter((participant) => defaultSplitHint.addedIds.includes(participant.id))
          .map((participant) => participant.name ?? participant.email ?? ''),
        defaultSplitHint.outdated,
      ) ?? t('expense.default_split_used'))
    : undefined;

  const amountCents = toInteger(amount);
  const payersNote = noPayer
    ? t('expense.validation.no_payer')
    : 0 !== getPayersDifference(amountCents, payers)
      ? t('expense.payers_mismatch', {
          paid: formatMoney(
            (payers ?? []).reduce((sum, p) => sum + p.paid, 0),
            currency,
          ),
          total: formatMoney(amountCents, currency),
        })
      : undefined;

  return (
    <>
      <DroidAmountField
        ref={amountRef}
        isAmountTooLarge={isAmountTooLarge}
        autoFocus={!expenseId}
        onPressCurrency={() => setCurrencyOpen(true)}
      />
      <FxBox
        key={fxBoxKey(currency, fxTarget)}
        amountCents={amountCents}
        currency={currency}
        target={fxTarget}
        day={fxDay}
        targetKind={group ? 'group' : 'main'}
        status={fxStatus}
        manualRate={fxManualRate}
        onManualRate={setFxManualRate}
        isEdit={!!expenseId}
      />
      <WhatForField ref={descriptionRef} />
      <GroupField isEditing={!!expenseId} />
      <Section footer={repeatFooter} separatorInset={DETAIL_INSET}>
        <DateRow />
        {/* Payments don't repeat, and expenses several people paid don't yet. */}
        {SplitType.SETTLEMENT === splitType || payers?.length ? null : <RepeatRow />}
        <ReceiptRow isEditing={!!expenseId} />
      </Section>
      <SplitSummaryRow />
      {payersNote || isWaitingForInvite || defaultSplitNote ? (
        <Text
          variant="footnote"
          color={payersNote ? 'negative' : 'secondaryLabel'}
          style={styles.note}
        >
          {payersNote ?? (isWaitingForInvite ? t('expense.split_waiting') : defaultSplitNote)}
        </Text>
      ) : null}
      <SharesList />
      <ForYouLine />

      <CurrencySheet
        visible={currencyOpen}
        value={currency}
        recent={recentCurrencies}
        pinned={pinnedCurrency}
        onChange={onChangeCurrency}
        onClose={() => setCurrencyOpen(false)}
      />
      <GroupPickerSheet isEditing={!!expenseId} />
      <WhoPaidSheet />
      <PayersSheet />
    </>
  );
};

const styles = StyleSheet.create({
  note: { marginHorizontal: spacing[4], marginTop: spacing[1] },
});
