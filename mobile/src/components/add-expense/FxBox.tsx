/**
 * Under the amount, when it is paid in another currency than it settles in (0.8, B1 shots
 * add-currency / add-rate): the amount in that currency, the rate and where it comes from, and a
 * field to type the rate by hand. Neutral throughout: a rate typed by hand or a missing rate is
 * not an error. The website's box (src/components/AddExpense/FxBox.tsx) reads the same states.
 */
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, TextInput, View } from 'react-native';

import {
  convertAmount,
  formatRate,
  invertRate,
  rateDisplay,
  rateEntryInverted,
  readTypedRate,
} from '~/utils/fx';
import { type FxStatus, localDecimal, rateFieldText, rateUpdatedFrom } from '~/utils/fxStatus';

import { Button, Section, Spinner, Text } from '@/components/ui';
import { currencyInSentence, currencyName, currencySymbol, formatFxDay } from '@/lib/fx/text';
import { formatMoney } from '@/lib/money';
import { colors, layout, radii, spacing } from '@/theme/tokens';

import { fxBoxKind } from './rateLater';
import { useIsRateLater } from './useIsRateLater';

export interface FxBoxProps {
  amountCents: number;
  currency: string;
  target: string;
  /** The calendar day whose rate applies. */
  day: string;
  /** What the target is: the group's currency, your main one, or a settle-up's row. */
  targetKind: 'group' | 'main' | 'settle';
  status: FxStatus;
  manualRate: string | null;
  onManualRate: (rate: string | null) => void;
  /** Of a saved expense: it needs its rate now. */
  isEdit?: boolean;
  /** Without its own card, at the right under the amount (iPhone's add expense). */
  embedded?: boolean;
}

const localToday = () => {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

export const FxBox: React.FC<FxBoxProps> = ({
  amountCents,
  currency,
  target,
  day,
  targetKind,
  status,
  manualRate,
  onManualRate,
  isEdit = false,
  embedded = false,
}) => {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const translate = {
    exists: (key: string) => i18n.exists(key),
    t: (key: string) => t(key as never),
  };
  const { ecb } = status;
  const kind = fxBoxKind(status, { isRateLater: useIsRateLater(currency, target, day), isEdit });

  // The rate field reads the way round that gives 1 or more (call 10). Once someone types, it
  // stays that way, so a rate arriving later never flips what they typed.
  const [lockedInverted, setLockedInverted] = useState<boolean | null>(null);
  const inverted =
    lockedInverted ??
    rateEntryInverted({ currency, target, ecbRate: ecb?.ok ? ecb.rate : null, manualRate });
  const [text, setText] = useState(() =>
    rateFieldText(manualRate, currency, target, inverted, lang),
  );
  const [editing, setEditing] = useState(null !== manualRate);
  // Opened with its button: the field takes the cursor, or the rate would be typed into the amount
  const [justOpened, setJustOpened] = useState(false);
  // The day the box opened on: a rate typed by hand is said to be kept once the date moves
  const [openedOn] = useState(day);

  // A new ECB rate after the date changed is said once (call 6)
  const previous = useRef<{ day: string; rate: string } | null>(null);
  const [updatedFrom, setUpdatedFrom] = useState<string | null>(null);
  useEffect(() => {
    if (!ecb?.ok) {
      return;
    }
    setUpdatedFrom(rateUpdatedFrom(previous.current, day, ecb));
    previous.current = { day, rate: ecb.rate };
  }, [ecb, day]);

  if (!status.converting) {
    return null;
  }

  const type = (value: string) => {
    setLockedInverted(inverted);
    setText(value);
    if ('' === value.trim()) {
      onManualRate(null);
      return;
    }
    // Read as the language writes numbers: "27.548" is 27548 in Italian (as shown above it)
    const parsed = readTypedRate(value, lang);
    onManualRate(parsed && inverted ? invertRate(parsed) : (parsed ?? value));
  };

  const useEcb = () => {
    setText('');
    setEditing(false);
    onManualRate(null);
  };

  const startEditing = () => {
    setEditing(true);
    setJustOpened(true);
    if (ecb?.ok) {
      type(localDecimal(rateDisplay(ecb.rate, currency, target).value, lang));
    }
  };

  const base = inverted ? target : currency;
  const showField = editing || null !== manualRate || 'failed' === kind || 'notCovered' === kind;
  const isPayment = 'settle' === targetKind;
  // A payment of an earlier day keeps that day's rate
  const isPaymentToday = isPayment && day === localToday();
  const sourceLine =
    ecb?.ok && isPaymentToday
      ? t('fx.settle.today', { date: formatFxDay(ecb.rateDate, lang) })
      : ecb?.ok
        ? t('fx.box.src.ecb', { date: formatFxDay(ecb.rateDate, lang) })
        : null;

  const box = (
    <View style={embedded ? styles.embedded : styles.box}>
      {'later' === kind ? (
        <>
          <Text weight="semibold">{t('offline.fx_title')}</Text>
          <Text variant="footnote" color="secondaryLabel">
            {isPayment
              ? t('offline.fx_body_payment', { date: formatFxDay(day, lang) })
              : t('offline.fx_body', {
                  date: formatFxDay(day, lang),
                  cur: currencyInSentence(currency, translate),
                })}
          </Text>
          {showField ? null : (
            <Button
              size="small"
              variant="plain"
              title={t('offline.fx_type')}
              onPress={startEditing}
              // 34dp high, 48 to touch
              hitSlop={7}
            />
          )}
        </>
      ) : 'loading' === kind ? (
        <View style={styles.row}>
          <Spinner />
          <Text color="secondaryLabel">
            {t('fx.box.loading', { date: formatFxDay(day, lang) })}
          </Text>
        </View>
      ) : 'rate' === kind && status.rate ? (
        <>
          <Text variant="title2" weight="bold" style={styles.amount}>
            {formatMoney(convertAmount(amountCents, status.rate), target)}
          </Text>
          {isPaymentToday ? null : (
            <Text variant="footnote" color="secondaryLabel">
              {t('main' === targetKind ? 'fx.box.in.main' : 'fx.box.in.group', {
                cur: currencyInSentence(target, translate),
              })}
            </Text>
          )}
        </>
      ) : 'notCovered' === kind ? (
        <>
          <Text weight="semibold">
            {t('fx.box.none.title', { code: currency, name: currencyName(currency, translate) })}
          </Text>
          <Text variant="footnote" color="secondaryLabel">
            {t('fx.box.none.body', { cur: currencyInSentence(target, translate) })}
          </Text>
        </>
      ) : 'failed' === kind ? (
        <>
          <Text weight="semibold">{t('fx.box.fail.title')}</Text>
          <Text variant="footnote" color="secondaryLabel">
            {t('fx.box.fail.body')}
          </Text>
          <Button
            size="small"
            variant="gray"
            title={t('fx.box.fail.retry')}
            onPress={status.refetch}
          />
        </>
      ) : null}

      {status.rate && !showField && ecb?.ok ? (
        <View style={[styles.source, embedded ? styles.end : null]}>
          <Text variant="footnote" color="secondaryLabel">
            {formatRate(ecb.rate, currency, target, lang)} · {sourceLine}
          </Text>
          {/* Today (or later) just uses the latest rate published so far (call 18) */}
          {ecb.rateDate !== day && day < localToday() ? (
            <Text variant="footnote" color="secondaryLabel">
              {t('fx.box.src.weekend')}
            </Text>
          ) : null}
          {updatedFrom ? (
            <Text variant="footnote" color="secondaryLabel">
              {t('fx.box.date.updated', {
                date: formatFxDay(day, lang),
                old: formatRate(updatedFrom, currency, target, lang),
              })}
            </Text>
          ) : null}
          <Button size="small" variant="plain" title={t('fx.box.edit')} onPress={startEditing} />
        </View>
      ) : null}

      {showField && 'loading' !== kind ? (
        <View style={[styles.source, embedded ? styles.end : null]}>
          <Text variant="footnote" weight="semibold">
            {t('fx.box.rate.label')}
          </Text>
          <View style={styles.row}>
            <Text weight="semibold" style={styles.tabular}>
              {lang.startsWith('it') ? `1 ${currencySymbol(base)} =` : `${currencySymbol(base)}1 =`}
            </Text>
            <TextInput
              value={text}
              onChangeText={type}
              autoFocus={justOpened}
              // Once only: shown again later, e.g. when a rate fails to load, it leaves the cursor alone
              onFocus={() => setJustOpened(false)}
              keyboardType="decimal-pad"
              autoComplete="off"
              accessibilityLabel={t('fx.box.rate.label')}
              accessibilityHint={t('fx.box.rate.hint')}
              selectionColor={colors.tint}
              cursorColor={colors.tint}
              style={[styles.field, status.invalid ? styles.fieldInvalid : null]}
            />
          </View>
          <Text variant="footnote" color="secondaryLabel">
            {t('fx.box.rate.hint')}
          </Text>
          {null !== manualRate && ecb?.ok ? (
            <>
              <Text variant="footnote" color="secondaryLabel">
                {t('fx.box.hand.mark')}
                {day !== openedOn ? ` · ${t('fx.box.hand.kept')}` : ''}
              </Text>
              <Button
                size="small"
                variant="plain"
                title={t('fx.box.hand.reset', {
                  rate: formatRate(ecb.rate, currency, target, lang),
                })}
                onPress={useEcb}
              />
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );
  return embedded ? box : <Section>{box}</Section>;
};

const styles = StyleSheet.create({
  box: {
    paddingHorizontal: layout.rowPadding,
    paddingVertical: spacing[3],
    gap: spacing[1],
    alignItems: 'flex-start',
  },
  embedded: {
    alignSelf: 'stretch',
    alignItems: 'flex-end',
    gap: spacing[1],
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  amount: {
    fontVariant: ['tabular-nums'],
  },
  source: {
    gap: spacing[1],
    paddingTop: spacing[1],
    alignItems: 'flex-start',
  },
  end: { alignItems: 'flex-end' },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  field: {
    minWidth: 120,
    minHeight: 44,
    paddingHorizontal: spacing[3],
    borderRadius: radii.field,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: colors.separator,
    color: colors.label,
    fontVariant: ['tabular-nums'],
  },
  fieldInvalid: {
    borderColor: colors.destructive,
  },
});
