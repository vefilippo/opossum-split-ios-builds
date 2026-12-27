import { SegmentedControl } from '@expo/ui/community/segmented-control';
import { SplitType } from '@prisma/client';
import { formatSignedMoney } from '@/lib/money';
import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { toInteger } from '~/utils/numbers';

import {
  Avatar,
  Icon,
  ListRow,
  Section,
  SectionHeader,
  Separator,
  Sheet,
  SheetHeader,
  Text,
  icons,
  rowInset,
} from '@/components/ui';
import { useFxStatus } from '@/lib/fx/useFxStatus';
import { haptics } from '@/lib/haptics';
import {
  type Participant,
  isSplitWaitingForInvite,
  useAddExpenseStore,
} from '@/store/addExpenseStore';
import { getFxTarget } from '@/store/addExpenseStore';
import { colors, layout, radii, spacing, typography } from '@/theme/tokens';

import {
  type SplitStatus,
  getParticipantShare,
  getSplitInputText,
  getSplitStatus,
  isEveryoneIncluded,
  parseSplitValue,
} from './splitStatus';
import { PaidByRow } from './DetailRows';
import { fxDayOf, previewShares } from './fxPreview';
import { cleanDecimalInput, showAmountInput } from './amountInput';

export type EditableSplitType = Exclude<SplitType, 'SETTLEMENT'>;

const SPLIT_TYPES: EditableSplitType[] = [
  SplitType.EQUAL,
  SplitType.EXACT,
  SplitType.PERCENTAGE,
  SplitType.SHARE,
  SplitType.ADJUSTMENT,
];

const AVATAR_SIZE = 32;

const formatAmount = (currency: string, amount: number) =>
  formatSignedMoney(toInteger(amount), currency);

const useStatusText = (status: SplitStatus, currency: string) => {
  const { t } = useTranslation();

  switch (status.kind) {
    case 'perPerson':
      return t('expense.per_person', { amount: formatAmount(currency, status.amount) });
    case 'remainingPercentage':
      return t('expense.remaining_percentage', { percentage: status.percentage });
    case 'remainingAmount':
      return t('expense.remaining_amount', { amount: formatAmount(currency, status.amount) });
    case 'totalShares':
      return t('expense.total_shares', { shares: status.shares });
    case 'remainingToSplit':
      return t('expense.remaining_to_split', { amount: formatAmount(currency, status.amount) });
  }
};

/** Everyone's values for one split type. Mounted per type, so the inputs start from the form. */
export const SplitInputs: React.FC<{ splitType: EditableSplitType; disabled: boolean }> = ({
  splitType,
  disabled,
}) => {
  const { t, i18n } = useTranslation();
  const participants = useAddExpenseStore((s) => s.participants);
  const currency = useAddExpenseStore((s) => s.currency);
  const amount = useAddExpenseStore((s) => s.amount);
  const paidBy = useAddExpenseStore((s) => s.paidBy);
  const canSplitScreenClosed = useAddExpenseStore((s) => s.canSplitScreenClosed);
  const { addOrUpdateParticipant } = useAddExpenseStore((s) => s.actions);
  const [texts, setTexts] = useState(() =>
    Object.fromEntries(
      participants.map((participant) => [
        participant.id,
        getSplitInputText(participant, splitType),
      ]),
    ),
  );

  const statusText = useStatusText(getSplitStatus(splitType, participants, amount), currency);
  const isEqual = SplitType.EQUAL === splitType;
  const allSelected = isEveryoneIncluded(participants);

  const onChangeText = (participant: Participant, text: string) => {
    setTexts((current) => ({ ...current, [participant.id]: text }));
    addOrUpdateParticipant({ ...participant, splitShare: parseSplitValue(text, splitType) });
  };

  const toggle = (participant: Participant) => {
    haptics.selection();
    addOrUpdateParticipant({ ...participant, splitShare: 0 === participant.splitShare ? 1 : 0 });
  };

  const toggleAll = () => {
    haptics.selection();
    participants.forEach((participant) =>
      addOrUpdateParticipant({ ...participant, splitShare: allSelected ? 0 : 1 }),
    );
  };

  const suffix =
    SplitType.PERCENTAGE === splitType
      ? '%'
      : SplitType.SHARE === splitType
        ? t('expense.shares_suffix')
        : undefined;
  const prefix =
    SplitType.EXACT === splitType || SplitType.ADJUSTMENT === splitType ? currency : undefined;

  // In another currency, shares show in the one it settles in (0.8), worked out like the website
  const fxTarget = useAddExpenseStore(getFxTarget);
  const fxStatus = useFxStatus(
    currency,
    fxTarget,
    fxDayOf(useAddExpenseStore((s) => s.expenseDate)),
    useAddExpenseStore((s) => s.fxManualRate),
  );
  // Subscribed, not read once: the preview follows every change to the split while it's open
  const formState = useAddExpenseStore((s) => s);
  const converted = fxStatus.converting ? previewShares(formState, fxStatus.rate) : null;
  const shareText = (participant: Participant) => {
    const share = converted?.get(participant.id);
    return undefined === share
      ? formatAmount(currency, getParticipantShare(participant, paidBy, amount))
      : formatSignedMoney(share, fxTarget);
  };

  return (
    <View>
      {converted ? (
        <Text variant="footnote" color="secondaryLabel" style={styles.sharesIn}>
          {t('fx.box.shares.in', { cur: fxTarget })}
        </Text>
      ) : null}
      {participants.map((participant, index) => {
        const name = participant.name ?? participant.email ?? '';
        const avatar = (
          <Avatar
            name={participant.name}
            email={participant.email}
            image={participant.image}
            size={AVATAR_SIZE}
          />
        );

        return (
          <React.Fragment key={participant.id}>
            {0 < index ? <Separator inset={rowInset(AVATAR_SIZE)} /> : null}
            {isEqual && 'ios' === Platform.OS ? (
              <ListRow
                left={
                  <View style={styles.checkRow}>
                    <Icon
                      name={0 !== participant.splitShare ? icons.success : icons.unselected}
                      size={24}
                      color={0 !== participant.splitShare ? colors.tint : colors.tertiaryLabel}
                    />
                    {avatar}
                  </View>
                }
                title={name}
                right={
                  <Text weight="semibold" tabular>
                    {shareText(participant)}
                  </Text>
                }
                disabled={disabled}
                onPress={() => toggle(participant)}
                accessibilityLabel={`${name}, ${shareText(participant)}`}
                selected={0 !== participant.splitShare}
              />
            ) : isEqual ? (
              <ListRow
                left={avatar}
                title={name}
                subtitle={shareText(participant)}
                accessory={0 !== participant.splitShare ? 'checkmark' : undefined}
                disabled={disabled}
                onPress={() => toggle(participant)}
                accessibilityLabel={name}
              />
            ) : (
              <ListRow
                left={avatar}
                title={name}
                subtitle={SplitType.EXACT === splitType ? undefined : shareText(participant)}
                right={
                  <View style={styles.valueField}>
                    {prefix ? <Text color="secondaryLabel">{prefix}</Text> : null}
                    <TextInput
                      value={showAmountInput(texts[participant.id], i18n.language)}
                      onChangeText={(text) => onChangeText(participant, cleanDecimalInput(text))}
                      editable={!disabled}
                      keyboardType="decimal-pad"
                      selectTextOnFocus
                      placeholder="0"
                      placeholderTextColor={colors.placeholder}
                      selectionColor={colors.tint}
                      cursorColor={colors.tint}
                      accessibilityLabel={t('expense.split_value_label', { name })}
                      style={styles.valueInput}
                    />
                    {suffix ? <Text color="secondaryLabel">{suffix}</Text> : null}
                  </View>
                }
              />
            )}
          </React.Fragment>
        );
      })}
      <Separator inset={0} />
      <View style={styles.footer}>
        <Text
          variant="footnote"
          weight="semibold"
          color={canSplitScreenClosed ? 'secondaryLabel' : 'destructive'}
          style={styles.status}
          accessibilityLiveRegion="polite"
        >
          {statusText}
        </Text>
        {isEqual ? (
          <Pressable onPress={toggleAll} disabled={disabled} hitSlop={8} accessibilityRole="button">
            <Text variant="footnote" weight="semibold" color="tint">
              {allSelected ? t('expense.deselect_all') : t('expense.select_all')}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
};

/**
 * iPhone (E1): who paid, a segmented control for how it's split, everyone's values, and what's left
 * to assign, like Android's WhoPaidSheet. It can't be closed until the split adds up.
 */
export const SplitEditorSheet: React.FC = () => {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const splitScreenOpen = useAddExpenseStore((s) => s.splitScreenOpen);
  const canSplitScreenClosed = useAddExpenseStore((s) => s.canSplitScreenClosed);
  const splitType = useAddExpenseStore((s) => s.splitType);
  const isWaitingForInvite = useAddExpenseStore(isSplitWaitingForInvite);
  const { setSplitType, setSplitScreenOpen } = useAddExpenseStore((s) => s.actions);

  // One sheet at a time: "Multiple people" opens its own once this one is gone
  const payersNext = useRef(false);
  const { setPayersScreenOpen } = useAddExpenseStore((s) => s.actions);

  const close = () => {
    if (canSplitScreenClosed) {
      setSplitScreenOpen(false);
    }
  };

  const editableType = SplitType.SETTLEMENT === splitType ? SplitType.EQUAL : splitType;

  return (
    <Sheet
      visible={splitScreenOpen}
      onClose={close}
      onDismiss={() => {
        if (payersNext.current) {
          payersNext.current = false;
          setPayersScreenOpen(true);
        }
      }}
      dismissible={canSplitScreenClosed}
      size="large"
      padded={false}
    >
      <SheetHeader
        title={t('droid.split_title')}
        confirm={{ label: t('expense.done'), onPress: close, disabled: !canSplitScreenClosed }}
      />
      <ScrollView
        style={styles.scroll}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={[{ paddingBottom: insets.bottom }]}
      >
        <Section>
          <PaidByRow
            onSeveral={() => {
              payersNext.current = true;
              setSplitScreenOpen(false);
            }}
          />
        </Section>
        <SectionHeader title={t('droid.split_how')} />
        <View style={styles.segments}>
          <SegmentedControl
            values={SPLIT_TYPES.map((type) => t(`expense.split_short.${type}`))}
            selectedIndex={SPLIT_TYPES.indexOf(editableType)}
            enabled={!isWaitingForInvite}
            onChange={({ nativeEvent }) => {
              const type = SPLIT_TYPES[nativeEvent.selectedSegmentIndex];
              if (type && type !== splitType) {
                haptics.selection();
                setSplitType(type);
              }
            }}
          />
        </View>
        {isWaitingForInvite ? (
          <Text variant="footnote" align="center" style={styles.waiting}>
            {t('expense.split_waiting')}
          </Text>
        ) : null}
        <Section>
          <SplitInputs key={splitType} splitType={editableType} disabled={isWaitingForInvite} />
        </Section>
      </ScrollView>
    </Sheet>
  );
};

const styles = StyleSheet.create({
  sharesIn: {
    paddingHorizontal: layout.rowPadding,
    paddingTop: 'ios' === Platform.OS ? spacing[3] : 0,
    paddingBottom: spacing[2],
  },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  segments: {
    paddingHorizontal: layout.rowPadding,
    paddingBottom: spacing[3],
  },
  waiting: {
    paddingHorizontal: layout.rowPadding,
    paddingBottom: spacing[3],
  },
  scroll: {
    flex: 1,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[3],
    paddingHorizontal: layout.rowPadding,
    paddingVertical: spacing[3],
  },
  status: {
    flex: 1,
  },
  valueField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  valueInput: {
    ...typography.body,
    lineHeight: undefined,
    minWidth: 76,
    paddingHorizontal: spacing[2],
    paddingVertical: spacing[1] + 2,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    backgroundColor: colors.tertiaryFill,
    color: colors.label,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
});
