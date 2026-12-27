import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, type TextInputInstance } from 'react-native';

import { canPayInOtherCurrency } from '~/utils/fxView';

import { fxDayOf } from '@/components/add-expense/fxPreview';
import { getPersonName, useCurrentUser } from '@/components/expense';
import { FriendBalanceRow } from '@/components/friend/FriendBalanceRow';
import { NotOnPhone, UpdatedLine } from '@/components/offline';
import {
  EmptyState,
  FullScreenSpinner,
  Icon,
  ListRow,
  Section,
  icons,
  rowInset,
} from '@/components/ui';
import { type RouterOutputs, api } from '@/lib/api';
import { showMessage } from '@/lib/dialogs';
import { useNotOnPhone } from '@/lib/offline/useNotOnPhone';
import { colors } from '@/theme/tokens';

import { SettleFx, useSettleFx } from './SettleFx';
import {
  SettleBalance,
  SettleNotes,
  useSettleUpdatedLabel,
  useWaitingPayments,
} from './SettleNotes';
import { SettleUpPayment } from './SettleUpPayment';
import { balanceChange } from './balanceChange';
import { settleCurrencyChoice } from './payload';
import { Notice, SettleHeader, readAmount, toAmountInput, useSettleUpSave } from './shared';
import { useFirstRefresh } from './useFirstRefresh';
import { paymentDateOf, paymentItem, toPerson } from './waitingPayment';

type GroupBalance = NonNullable<RouterOutputs['group']['getGroupDetails']>['groupBalances'][number];
type Selection = Pick<GroupBalance, 'firendId' | 'currency' | 'amount'>;

/**
 * Port of the web's src/components/group/GroupSettleUp.tsx: records a payment between the current
 * user and one member, inside this group only. `friendId` narrows the choice to that member.
 */
export const GroupSettleUp: React.FC<{ groupId: number; friendId?: number }> = ({
  groupId,
  friendId,
}) => {
  const { t } = useTranslation();
  const currentUser = useCurrentUser();
  const groupQuery = api.group.getGroupDetails.useQuery({ groupId });
  const notOnPhone = useNotOnPhone(groupQuery);
  const updated = useSettleUpdatedLabel(groupQuery);
  const { refreshing, refreshed } = useFirstRefresh(groupQuery);
  const { save: runSave, saving } = useSettleUpSave({
    fallback: { pathname: '/groups/[groupId]', params: { groupId: String(groupId) } },
  });

  const members = groupQuery.data?.groupUsers.map((groupUser) => groupUser.user) ?? [];
  const membersById = new Map(members.map((member) => [member.id, member]));
  const balances = (groupQuery.data?.groupBalances ?? [])
    .filter(
      (b) =>
        b.userId === currentUser?.id &&
        0 !== b.amount &&
        (undefined === friendId || b.firendId === friendId),
    )
    .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));

  // Keep only what was picked, so what is shown and paid always comes from the latest balances.
  const [selection, setSelection] = useState<Selection | undefined>();
  const [amount, setAmount] = useState('');
  const [touched, setTouched] = useState(false);
  const [date, setDate] = useState('');
  const [initialized, setInitialized] = useState(false);
  const amountRef = useRef<TextInputInstance>(null);

  const currentBalance = selection
    ? balances.find((b) => b.firendId === selection.firendId && b.currency === selection.currency)
    : undefined;
  // A balance that is gone or now goes the other way is never paid with the old direction.
  const isStale =
    !!selection &&
    (!currentBalance || Math.sign(currentBalance.amount) !== Math.sign(selection.amount));
  const balanceToSettle = isStale ? undefined : currentBalance;
  const selectionChanged = isStale;
  const friend = balanceToSettle ? membersById.get(balanceToSettle.firendId) : undefined;
  const isCurrentUserPaying = 0 > (balanceToSettle?.amount ?? 0);
  const value = readAmount(amount);
  const waiting = useWaitingPayments(friend?.id, groupId, saving);

  // Paying in another currency (e.g. cash on the trip): converted at today's rate (0.8 call 5)
  const groupCurrency = groupQuery.data?.defaultCurrency ?? 'EUR';
  const [payCurrency, setPayCurrency] = useState<string | undefined>();
  const [manualRate, setManualRate] = useState<string | null>(null);
  const rowCurrency = balanceToSettle?.currency ?? groupCurrency;
  const canPickCurrency = canPayInOtherCurrency(rowCurrency, groupCurrency);
  const paidIn = settleCurrencyChoice(rowCurrency, groupCurrency, payCurrency);
  const today = fxDayOf(undefined);
  const fx = useSettleFx({ paidIn, rowCurrency, day: today, manualRate, value });
  const owedCents = Math.abs(balanceToSettle?.amount ?? 0);

  const choosePayCurrency = (code: string) => {
    if (code === paidIn) {
      return;
    }
    setPayCurrency(code);
    setManualRate(null);
    // The amount is typed again in the new currency
    setTouched(true);
    setAmount(code === rowCurrency ? toAmountInput(-owedCents) : '');
    if (code === rowCurrency && selection && balanceToSettle) {
      // Filled in from the current balance again
      setSelection({ ...selection, amount: balanceToSettle.amount });
    }
  };

  const selectBalance = (balance: GroupBalance | undefined) => {
    setSelection(
      balance
        ? { firendId: balance.firendId, currency: balance.currency, amount: balance.amount }
        : undefined,
    );
    setAmount(balance ? toAmountInput(balance.amount) : '');
    setTouched(false);
    setPayCurrency(undefined);
    setManualRate(null);
  };

  // With a single balance there is nothing to choose, so open straight on the payment.
  const [firstBalance] = balances;
  if (!initialized && groupQuery.data && currentUser) {
    setInitialized(true);
    if (1 === balances.length && firstBalance && membersById.has(firstBalance.firendId)) {
      selectBalance(firstBalance);
    }
  }

  const change =
    selection && balanceToSettle && !saving
      ? balanceChange({
          picked: selection.amount,
          current: balanceToSettle.amount,
          refreshed,
          touched,
        })
      : 'same';
  if ('follow' === change) {
    selectBalance(balanceToSettle);
  }

  const save = () =>
    runSave(() => {
      if (!balanceToSettle || !friend || !currentUser) {
        return null;
      }

      if (null === value) {
        showMessage(
          t('common.cant_save'),
          t('balances.settle.amount_invalid'),
          t('common.ok'),
          () => amountRef.current?.focus(),
        );
        return null;
      }

      // Another currency needs a rate first; offline the server converts it when it is sent
      if (fx.blocked) {
        showMessage(t('common.cant_save'), fx.blocked, t('common.ok'));
        return null;
      }

      return paymentItem({
        currentUserId: currentUser.id,
        friend: toPerson(friend),
        group: { id: groupId, name: groupQuery.data?.name ?? null },
        groupCurrency,
        isCurrentUserPaying,
        rowCurrency,
        currency: paidIn,
        value,
        manualRate,
        expenseDate: paymentDateOf(date, new Date()),
        recordedDay: today,
      });
    });

  const title = t('screens.settle_up');

  if (notOnPhone) {
    return (
      <>
        <SettleHeader title={title} />
        <NotOnPhone />
      </>
    );
  }

  if (groupQuery.isLoading || !currentUser) {
    return (
      <>
        <SettleHeader title={title} />
        <FullScreenSpinner grouped />
      </>
    );
  }

  // A failed refresh leaves the balances loaded earlier good to go on; the sheet says their age
  if (!groupQuery.data) {
    return (
      <>
        <SettleHeader title={title} />
        <EmptyState
          icon={icons.error}
          title={t('balances.settle.load_error')}
          description={groupQuery.error?.message}
          actionLabel={t('common.retry')}
          onAction={() => void groupQuery.refetch()}
        />
      </>
    );
  }

  if (!balanceToSettle || !friend) {
    if (!balances.length) {
      return (
        <>
          <SettleHeader title={t('balances.settle.group_title')} />
          {selectionChanged ? (
            <Notice>{t('balances.settle.balances_changed_member')}</Notice>
          ) : null}
          <UpdatedLine label={updated} />
          <EmptyState icon={icons.success} title={t('balances.settle.group_settled')} />
        </>
      );
    }

    return (
      <>
        <SettleHeader title={t('balances.settle.group_title')} />
        {selectionChanged ? <Notice>{t('balances.settle.balances_changed_member')}</Notice> : null}
        <UpdatedLine label={updated} />
        <Section footer={t('balances.settle.member_footer')} separatorInset={rowInset(32)}>
          {balances.map((b) => {
            const member = membersById.get(b.firendId);

            return member ? (
              <FriendBalanceRow
                key={`${b.firendId}-${b.currency}`}
                friend={member}
                amount={b.amount}
                currency={b.currency}
                avatarSize={32}
                onPress={() => selectBalance(b)}
                accessory="chevron"
              />
            ) : (
              <ListRow
                key={`${b.firendId}-${b.currency}`}
                left={<Icon name={icons.personMissing} size={32} color={colors.secondaryLabel} />}
                title={t('balances.settle.left_member')}
                subtitle={t('balances.settle.left_member_hint')}
                disabled
              />
            );
          })}
        </Section>
      </>
    );
  }

  // iPhone: right under the amount
  const conversion = (
    <SettleFx
      fx={fx}
      pickFrom={canPickCurrency ? groupCurrency : null}
      onPick={choosePayCurrency}
      onManualRate={setManualRate}
      owed={{ cents: owedCents, name: getPersonName(friend), isCurrentUserPaying }}
    />
  );

  return (
    <>
      <SettleHeader
        title={t('balances.friend.settle_up')}
        onBack={1 < balances.length ? () => selectBalance(undefined) : undefined}
        save={{ onPress: save, loading: saving, disabled: refreshing, label: fx.saveLabel }}
      />
      <SettleNotes waiting={waiting} />
      {'say_so' === change ? <Notice>{t('offline.balance_changed')}</Notice> : null}
      <SettleUpPayment
        currentUser={currentUser}
        friend={friend}
        isCurrentUserPaying={isCurrentUserPaying}
        currency={paidIn}
        onPressCurrency={canPickCurrency ? () => fx.setPickerOpen(true) : undefined}
        amount={amount}
        onAmountChange={(text) => {
          setTouched(true);
          setAmount(text);
        }}
        onAmountFocus={() => setTouched(true)}
        amountRef={amountRef}
        amountError={'' !== amount && null === value ? t('balances.settle.amount_invalid') : null}
        date={date}
        onDateChange={setDate}
        balance={
          'ios' === Platform.OS || updated || waiting.length || 'say_so' === change ? (
            <SettleBalance
              cents={balanceToSettle.amount}
              currency={rowCurrency}
              name={getPersonName(friend)}
              updated={updated}
            />
          ) : null
        }
      >
        {'ios' === Platform.OS ? conversion : null}
      </SettleUpPayment>
      {'ios' === Platform.OS ? null : conversion}
    </>
  );
};
