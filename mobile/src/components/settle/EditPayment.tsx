import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, type TextInputInstance } from 'react-native';

import { toDateInputValue } from '~/utils/dates';

import { useCurrentUser } from '@/components/expense';
import { EmptyState, FullScreenSpinner, icons } from '@/components/ui';
import { api } from '@/lib/api';
import { showMessage } from '@/lib/dialogs';
import { type OutboxItem } from '@/lib/offline/types';
import { useOutbox } from '@/lib/offline/useOutbox';

import { SettleFx, useSettleFx } from './SettleFx';
import { SettleNotes } from './SettleNotes';
import { SettleUpPayment } from './SettleUpPayment';
import { type Opened, openToEdit, tooLateText } from './savePayment';
import { SettleHeader, readAmount, useSettleUpSave } from './shared';
import { type PaymentDraft, editedCurrency, paymentDateOf, paymentItem } from './waitingPayment';

/**
 * Changes a payment that is waiting or was refused (`/settle-up?waitingKey=`). It isn't sent while
 * it is open here; however the sheet closes, it goes out afterwards.
 */
export const EditPayment: React.FC<{ waitingKey: string }> = ({ waitingKey }) => {
  const { t } = useTranslation();
  const [opened, setOpened] = useState<Opened | null>(null);
  const state = useOutbox(({ items }) => items.find(({ key }) => waitingKey === key)?.state);

  useEffect(() => openToEdit(useOutbox.getState(), waitingKey, setOpened), [waitingKey]);

  if (opened && 'object' === typeof opened) {
    return <EditForm item={opened} />;
  }

  return (
    <>
      <SettleHeader title={t('balances.friend.settle_up')} />
      {opened ? (
        <EmptyState icon={icons.settle} title={t(tooLateText(opened, state))} />
      ) : (
        <FullScreenSpinner grouped />
      )}
    </>
  );
};

/** Who, where and which way stay as recorded: the balance it was for may be gone by now. */
const EditForm: React.FC<{ item: OutboxItem }> = ({ item }) => {
  const { t } = useTranslation();
  // Every payment's draft is written by `paymentItem`
  const draft = item.draft as PaymentDraft;
  const currentUser = useCurrentUser();
  const groupQuery = api.group.getGroupDetails.useQuery(
    { groupId: draft.group?.id ?? 0 },
    { enabled: null !== draft.group },
  );
  const { save: runSave, saving } = useSettleUpSave({
    fallback: '/balances',
    waitingKey: item.key,
  });

  const [amount, setAmount] = useState(String(draft.value));
  const [date, setDate] = useState(toDateInputValue(draft.expenseDate));
  const [currency, setCurrency] = useState(draft.currency);
  const [typedRate, setTypedRate] = useState({
    rate: draft.manualRate,
    target: draft.rowCurrency,
  });
  const amountRef = useRef<TextInputInstance>(null);

  const groupCurrency = groupQuery.data?.defaultCurrency;
  const { rowCurrency, canPick } = editedCurrency(draft, groupCurrency, item.refusal);
  // A rate is only good for the currency it was typed for
  const manualRate = typedRate.target === rowCurrency ? typedRate.rate : null;
  const paidIn = canPick ? currency : rowCurrency;
  const value = readAmount(amount);
  const fx = useSettleFx({ paidIn, rowCurrency, day: draft.recordedDay, manualRate, value });

  const setManualRate = (rate: string | null) => setTypedRate({ rate, target: rowCurrency });

  const save = () =>
    runSave(() => {
      if (null === value) {
        showMessage(
          t('common.cant_save'),
          t('balances.settle.amount_invalid'),
          t('common.ok'),
          () => amountRef.current?.focus(),
        );
        return null;
      }
      if (fx.blocked) {
        showMessage(t('common.cant_save'), fx.blocked, t('common.ok'));
        return null;
      }
      return paymentItem({
        ...draft,
        groupCurrency: groupCurrency ?? draft.groupCurrency,
        rowCurrency,
        currency: paidIn,
        value,
        manualRate,
        expenseDate: paymentDateOf(date, new Date(), draft),
      });
    });

  if (!currentUser) {
    return (
      <>
        <SettleHeader title={t('balances.friend.settle_up')} />
        <FullScreenSpinner grouped />
      </>
    );
  }

  // iPhone: right under the amount
  const conversion = (
    <SettleFx
      fx={fx}
      pickFrom={canPick ? rowCurrency : null}
      onPick={(code) => {
        if (code !== paidIn) {
          setCurrency(code);
          setManualRate(null);
          // The amount is typed again in the new currency
          setAmount('');
        }
      }}
      onManualRate={setManualRate}
    />
  );

  return (
    <>
      <SettleHeader
        title={t('balances.friend.settle_up')}
        save={{ onPress: save, loading: saving, label: fx.saveLabel }}
      />
      <SettleNotes />
      <SettleUpPayment
        currentUser={currentUser}
        friend={draft.friend}
        isCurrentUserPaying={draft.isCurrentUserPaying}
        currency={paidIn}
        onPressCurrency={canPick ? () => fx.setPickerOpen(true) : undefined}
        amount={amount}
        onAmountChange={setAmount}
        amountRef={amountRef}
        amountError={'' !== amount && null === value ? t('balances.settle.amount_invalid') : null}
        date={date}
        onDateChange={setDate}
      >
        {'ios' === Platform.OS ? conversion : null}
      </SettleUpPayment>
      {'ios' === Platform.OS ? null : conversion}
    </>
  );
};
