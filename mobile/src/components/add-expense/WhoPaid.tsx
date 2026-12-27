import { SplitType } from '@prisma/client';
import React from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import {
  Avatar,
  Button,
  Chip,
  ChipRow,
  Icon,
  MoneyWithWord,
  Sheet,
  Text,
  icons,
} from '@/components/ui';
import { useAppConfig } from '@/lib/appConfig';
import { useFxStatus } from '@/lib/fx/useFxStatus';
import { haptics } from '@/lib/haptics';
import { formatMoney } from '@/lib/money';
import {
  canChooseSeveralPayers,
  getFxTarget,
  isPendingInvite,
  isSplitWaitingForInvite,
  useAddExpenseStore,
} from '@/store/addExpenseStore';
import { androidRadii } from '@/theme/shapes';
import { colors, layout, spacing } from '@/theme/tokens';

import { forYouView } from './forYou';
import { fxDayOf, previewShares } from './fxPreview';
import { getParticipantShare } from './splitStatus';
import { type EditableSplitType, SplitInputs } from './SplitEditorSheet';
import { splitSummary } from './splitSummary';

const SPLIT_CHIPS: { type: EditableSplitType; key: string }[] = [
  { type: SplitType.EQUAL, key: 'droid.split_equal' },
  { type: SplitType.EXACT, key: 'droid.split_exact' },
  { type: SplitType.PERCENTAGE, key: 'droid.split_percent' },
  { type: SplitType.SHARE, key: 'droid.split_shares' },
  { type: SplitType.ADJUSTMENT, key: 'expense.split_short.ADJUSTMENT' },
];

const useFxRate = () => {
  const currency = useAddExpenseStore((s) => s.currency);
  const target = useAddExpenseStore(getFxTarget);
  const status = useFxStatus(
    currency,
    target,
    fxDayOf(useAddExpenseStore((s) => s.expenseDate)),
    useAddExpenseStore((s) => s.fxManualRate),
  );
  return { status, target };
};

/** "Paid by you and split equally between 4 people", for the row that opens the split. */
export const SplitSentence: React.FC = () => {
  const { t } = useTranslation();
  const participants = useAddExpenseStore((s) => s.participants);
  const paidBy = useAddExpenseStore((s) => s.paidBy);
  const payers = useAddExpenseStore((s) => s.payers);
  const splitType = useAddExpenseStore((s) => s.splitType);
  const currentUser = useAddExpenseStore((s) => s.currentUser);
  const included = participants.filter((p) => 0 !== p.splitShare);
  const summary = splitSummary({
    payerIsYou: paidBy?.id === currentUser?.id,
    payerName: paidBy?.name ?? paidBy?.email ?? '',
    severalPayers: !!payers?.length,
    splitType,
    count: included.length,
  });
  const payer = 'name' in summary.payer ? summary.payer.name : t(summary.payer.key as never);
  const between = t('droid.split_between' as never, { count: summary.count });

  return (
    <Text variant="subheadline">
      <Trans
        i18nKey="droid.split_sentence"
        values={{ payer, how: t(summary.howKey as never), between }}
        components={{ b: <Text variant="subheadline" weight="bold" /> }}
      />
    </Text>
  );
};

/** The first four people, overlapping. */
export const SplitAvatars: React.FC = () => {
  const participants = useAddExpenseStore((s) => s.participants);
  return (
    <View style={styles.avatars}>
      {participants.slice(0, 4).map((p, index) => (
        <View key={p.id} style={0 < index ? styles.overlap : null}>
          <Avatar name={p.name} email={p.email} image={p.image} size={30} />
        </View>
      ))}
    </View>
  );
};

/** "Chi ha pagato, chi partecipa": avatars and one sentence, opening the sheet (B1 call 9). */
export const SplitSummaryRow: React.FC = () => {
  const { t } = useTranslation();
  const { setSplitScreenOpen } = useAddExpenseStore((s) => s.actions);

  return (
    <>
      <Text variant="subheadline" weight="semibold" style={styles.heading}>
        {t('droid.split_title')}
      </Text>
      <Pressable
        onPress={() => setSplitScreenOpen(true)}
        accessibilityRole="button"
        android_ripple={{ color: colors.highlight }}
        style={styles.summary}
      >
        <SplitAvatars />
        <View style={styles.sentence}>
          <SplitSentence />
        </View>
        <Icon name={icons.chevronRight} size={22} color={colors.secondaryLabel} />
      </Pressable>
    </>
  );
};

/** The shares on the form, read-only, in the currency it settles in (shot add-scrolled). */
export const SharesList: React.FC = () => {
  const { t } = useTranslation();
  const formState = useAddExpenseStore((s) => s);
  const { participants, paidBy, amount, currency, currentUser } = formState;
  const { status, target } = useFxRate();
  const converted = status.converting ? previewShares(formState, status.rate) : null;
  const shareCurrency = converted ? target : currency;
  const included = participants.filter((p) => 0 !== p.splitShare);

  return (
    <View style={styles.block}>
      <Text variant="subheadline" weight="semibold">
        {t('droid.whos_in')}{' '}
        <Text variant="footnote" color="secondaryLabel">
          {t('fx.box.shares.in', { cur: shareCurrency })}
        </Text>
      </Text>
      {included.map((p) => {
        const share = converted?.get(p.id) ?? getParticipantShare(p, paidBy, amount) * 100;
        return (
          <View key={p.id} style={styles.shareRow}>
            <Avatar name={p.name} email={p.email} image={p.image} size={30} />
            <Text style={styles.flex} numberOfLines={1}>
              {p.id === currentUser?.id ? t('expense.payer_you') : (p.name ?? p.email ?? '')}
            </Text>
            <Text weight="bold">{formatMoney(Math.abs(Math.round(share)), shareCurrency)}</Text>
          </View>
        );
      })}
    </View>
  );
};

/** The website's "Per te / For you" line. */
export const ForYouLine: React.FC<{ inCard?: boolean }> = ({ inCard = false }) => {
  const { t } = useTranslation();
  const s = useAddExpenseStore((state) => state);
  const { status, target } = useFxRate();
  const view = forYouView({
    amount: s.amount,
    rate: status.converting ? status.rate : '1',
    target,
    currency: s.currency,
    splitType: s.splitType,
    paidById: s.paidBy?.id,
    participants: s.participants,
    currentUserId: s.currentUser?.id ?? -1,
  });

  return (
    <View style={inCard ? styles.forYouRow : styles.forYou}>
      <Text weight={inCard ? undefined : 'bold'}>{t('web.add.for_you')}</Text>
      {'money' === view.kind ? (
        <MoneyWithWord
          cents={view.cents}
          currency={view.currency}
          kind="you-total"
          layout="inline"
        />
      ) : (
        <Text variant="footnote" color="secondaryLabel" style={styles.flexEnd}>
          {'type_amount' === view.kind
            ? t('web.add.type_amount')
            : 'no_rate' === view.kind
              ? t('fx.box.none.result')
              : 'own_share' === view.kind
                ? t('web.add.own_share')
                : t('web.money.not_involved')}
        </Text>
      )}
    </View>
  );
};

/** One sheet for who paid, how it's split and who's in (B1 call 12, shot add-split). */
export const WhoPaidSheet: React.FC = () => {
  const { t } = useTranslation();
  const open = useAddExpenseStore((s) => s.splitScreenOpen);
  const canClose = useAddExpenseStore((s) => s.canSplitScreenClosed);
  const participants = useAddExpenseStore((s) => s.participants);
  const paidBy = useAddExpenseStore((s) => s.paidBy);
  const payers = useAddExpenseStore((s) => s.payers);
  const splitType = useAddExpenseStore((s) => s.splitType);
  const currentUser = useAddExpenseStore((s) => s.currentUser);
  const isWaitingForInvite = useAddExpenseStore(isSplitWaitingForInvite);
  const { multiPayerEnabled } = useAppConfig();
  const showSeveral = useAddExpenseStore((s) => canChooseSeveralPayers(s, multiPayerEnabled));
  const { setSplitScreenOpen, setPaidBy, setPayersScreenOpen, setSplitType } = useAddExpenseStore(
    (s) => s.actions,
  );
  const { status, target } = useFxRate();
  const editable = SplitType.SETTLEMENT === splitType ? SplitType.EQUAL : splitType;

  const close = () => {
    if (canClose) {
      setSplitScreenOpen(false);
    }
  };

  return (
    <Sheet visible={open} onClose={close} size="large" padded={false}>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.sheet}
        keyboardShouldPersistTaps="handled"
      >
        <Text variant="title2" weight="bold">
          {t('droid.split_title')}
        </Text>
        <Text variant="subheadline" weight="semibold" style={styles.label}>
          {t('droid.split_paid_by')}
        </Text>
        <ChipRow>
          {participants.map((p) => (
            <Chip
              key={p.id}
              label={p.id === currentUser?.id ? t('expense.payer_you') : (p.name ?? p.email ?? '')}
              leading={<Avatar name={p.name} email={p.email} image={p.image} size={24} />}
              selected={!payers?.length && p.id === paidBy?.id}
              disabled={isPendingInvite(p)}
              onPress={() => {
                haptics.selection();
                setPaidBy(p);
              }}
            />
          ))}
          {showSeveral ? (
            <Chip
              label={t('droid.split_several_chip')}
              selected={!!payers?.length}
              onPress={() => setPayersScreenOpen(true)}
            />
          ) : null}
        </ChipRow>
        <Text variant="subheadline" weight="semibold" style={styles.label}>
          {t('droid.split_how')}
        </Text>
        <ChipRow>
          {SPLIT_CHIPS.map((chip) => (
            <Chip
              key={chip.type}
              label={t(chip.key as never)}
              selected={editable === chip.type}
              disabled={isWaitingForInvite}
              onPress={() => {
                if (chip.type !== splitType) {
                  haptics.selection();
                  setSplitType(chip.type);
                }
              }}
            />
          ))}
        </ChipRow>
        {isWaitingForInvite ? (
          <Text variant="footnote" style={styles.label}>
            {t('expense.split_waiting')}
          </Text>
        ) : null}
        <Text variant="subheadline" weight="semibold" style={styles.label}>
          {t('droid.whos_in')}
          {status.converting ? (
            <Text variant="footnote" color="secondaryLabel">
              {' '}
              {t('fx.box.shares.in', { cur: target })}
            </Text>
          ) : null}
        </Text>
        <View style={styles.inputs}>
          <SplitInputs key={splitType} splitType={editable} disabled={isWaitingForInvite} />
        </View>
      </ScrollView>
      <View style={styles.footer}>
        <Button title={t('droid.done')} size="large" onPress={close} disabled={!canClose} />
      </View>
    </Sheet>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  flexEnd: { flex: 1, textAlign: 'right' },
  heading: { marginHorizontal: spacing[4], marginTop: spacing[5], marginBottom: spacing[2] },
  summary: {
    marginHorizontal: spacing[4],
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    borderWidth: 1,
    borderColor: colors.secondaryLabel,
    borderRadius: androidRadii.field,
  },
  avatars: { flexDirection: 'row' },
  overlap: { marginLeft: -8 },
  sentence: { flex: 1 },
  block: { marginHorizontal: spacing[4], marginTop: spacing[4] },
  shareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    minHeight: 52,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
  },
  forYou: {
    marginHorizontal: spacing[4],
    marginTop: spacing[4],
    marginBottom: spacing[6],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[3],
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    borderRadius: androidRadii.field,
    backgroundColor: colors.fill,
  },
  // iPhone: a row of the split's card
  forYouRow: {
    minHeight: layout.rowMinHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[3],
    paddingHorizontal: layout.rowPadding,
    paddingVertical: spacing[2],
  },
  sheet: { paddingHorizontal: spacing[4], paddingBottom: spacing[4] },
  label: { marginTop: spacing[4], marginBottom: spacing[2] },
  inputs: { marginHorizontal: -spacing[4] },
  footer: { paddingHorizontal: spacing[4], paddingBottom: spacing[6], paddingTop: spacing[2] },
});
