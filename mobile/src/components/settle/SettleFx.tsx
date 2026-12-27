import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet } from 'react-native';

import { convertAmount } from '~/utils/fx';
import { settleOutcome } from '~/utils/fxView';
import { toInteger } from '~/utils/numbers';

import { FxBox } from '@/components/add-expense/FxBox';
import { fxDayOf } from '@/components/add-expense/fxPreview';
import { fxBoxKey } from '@/components/add-expense/fxReset';
import { useIsRateLater } from '@/components/add-expense/useIsRateLater';
import { CurrencySheet, ListRow, Section, Text } from '@/components/ui';
import { appFxKey, currencyInSentence, formatFxDay } from '@/lib/fx/text';
import { useFxStatus } from '@/lib/fx/useFxStatus';
import { formatMoney } from '@/lib/money';
import { useRecentCurrencies } from '@/store/recentCurrencies';
import { layout, spacing } from '@/theme/tokens';

import { settleButtonLabel, settleFxAmounts, settleFxBlocker, showsSettleOutcome } from './payload';

/** Where a payment in this currency stands: converted at the rate of the day it was recorded. */
export const useSettleFx = ({
  paidIn,
  rowCurrency,
  day,
  manualRate,
  value,
}: {
  paidIn: string;
  rowCurrency: string;
  day: string;
  manualRate: string | null;
  value: number | null;
}) => {
  const { t, i18n } = useTranslation();
  const status = useFxStatus(paidIn, rowCurrency, day, manualRate);
  const typedCents = null === value ? 0 : toInteger(value);
  const convertedCents =
    status.converting && status.rate ? convertAmount(typedCents, status.rate) : typedCents;
  const [pickerOpen, setPickerOpen] = useState(false);
  const blocker = settleFxBlocker(status, useIsRateLater(paidIn, rowCurrency, day));

  return {
    paidIn,
    rowCurrency,
    day,
    manualRate,
    status,
    typedCents,
    convertedCents,
    pickerOpen,
    setPickerOpen,
    /** Why it can't be saved yet, in words. */
    blocked: !blocker
      ? null
      : 'loading' === blocker
        ? t('fx.box.loading', { date: formatFxDay(day, i18n.language) })
        : String(t(appFxKey(blocker) as never)),
    /** "Registra 23,50 €" (call 13), with both amounts once it is converted. */
    saveLabel:
      null === value
        ? undefined
        : status.converting && status.rate
          ? t(
              'fx.settle.recordFx',
              settleFxAmounts(typedCents, paidIn, convertedCents, rowCurrency, i18n.language),
            )
          : settleButtonLabel(typedCents, paidIn, i18n.language),
  };
};

export interface SettleFxProps {
  fx: ReturnType<typeof useSettleFx>;
  /** The group's currency, when the payment can be made in another one. */
  pickFrom: string | null;
  onPick: (code: string) => void;
  onManualRate: (rate: string | null) => void;
  /** Says whether it settles the debt; left out when the balance isn't on show. */
  owed?: { cents: number; name: string; isCurrentUserPaying: boolean };
}

/** Paying in another currency (0.8 call 5): the currency, the rate and what it comes to. */
export const SettleFx: React.FC<SettleFxProps> = ({ fx, pickFrom, onPick, onManualRate, owed }) => {
  const { t, i18n } = useTranslation();
  const recentCurrencies = useRecentCurrencies((s) => s.recent);
  const { paidIn, rowCurrency, day, manualRate, status, typedCents, convertedCents } = fx;
  const { pickerOpen, setPickerOpen } = fx;
  // A payment recorded on an earlier day and edited now keeps that day's rate
  const isToday = day === fxDayOf(undefined);
  const outcome = owed ? settleOutcome(convertedCents, owed.cents) : null;

  const hint = isToday
    ? t('fx.settle.hint', {
        cur: currencyInSentence(rowCurrency, {
          exists: (key) => i18n.exists(key),
          t: (key) => t(key as never),
        }),
      })
    : undefined;

  return (
    <>
      {pickFrom && 'ios' === Platform.OS ? (
        // The currency itself is the button next to the amount
        hint && status.converting ? (
          <Text variant="footnote" color="secondaryLabel" style={styles.hint}>
            {hint}
          </Text>
        ) : null
      ) : pickFrom ? (
        <Section footer={hint}>
          <ListRow
            title={t('fx.picker.title')}
            detail={paidIn}
            accessory="chevron"
            onPress={() => setPickerOpen(true)}
          />
        </Section>
      ) : null}
      <FxBox
        key={fxBoxKey(paidIn, rowCurrency)}
        amountCents={typedCents}
        currency={paidIn}
        target={rowCurrency}
        day={day}
        targetKind="settle"
        status={status}
        manualRate={manualRate}
        onManualRate={onManualRate}
      />
      {owed &&
      outcome &&
      status.rate &&
      showsSettleOutcome({
        isCurrentUserPaying: owed.isCurrentUserPaying,
        converting: status.converting,
        typedCents,
      }) ? (
        <Text variant="footnote" color="secondaryLabel" style={styles.outcome}>
          {'settles' === outcome.kind
            ? t('fx.settle.settles', { name: owed.name })
            : t('fx.settle.leaves', {
                amount: formatMoney(outcome.cents, rowCurrency),
                name: owed.name,
              })}
        </Text>
      ) : null}
      <CurrencySheet
        visible={pickerOpen}
        value={paidIn}
        recent={recentCurrencies}
        pinned={pickFrom ? { code: pickFrom, kind: 'group' } : undefined}
        onChange={onPick}
        onClose={() => setPickerOpen(false)}
      />
    </>
  );
};

const styles = StyleSheet.create({
  hint: {
    paddingHorizontal: layout.sectionMargin + layout.rowPadding,
    paddingBottom: spacing[4],
  },
  outcome: {
    paddingHorizontal: layout.sectionMargin + ('ios' === Platform.OS ? layout.rowPadding : 0),
    paddingBottom: spacing[4],
  },
});
