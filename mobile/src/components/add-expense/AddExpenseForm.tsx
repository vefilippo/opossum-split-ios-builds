import { SplitType } from '@prisma/client';
import { formatMoney } from '@/lib/money';
import React, { type RefObject, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, TextInput, type TextInputInstance, View } from 'react-native';

import { toInteger } from '~/utils/numbers';
import { getPayersDifference } from '~/utils/payerDraft';

import { CategoryIcon } from '@/components/expense';
import {
  CurrencySheet,
  Icon,
  ListRow,
  PopUpButton,
  SETTINGS_ICON_SIZE,
  Section,
  SettingsIcon,
  Text,
  icons,
  rowInset,
} from '@/components/ui';
import { useFxStatus } from '@/lib/fx/useFxStatus';
import {
  getFxTarget,
  hasNoPayer,
  isSplitWaitingForInvite,
  useAddExpenseStore,
} from '@/store/addExpenseStore';
import { useRecentCurrencies } from '@/store/recentCurrencies';
import { colors, layout, spacing, typography } from '@/theme/tokens';

import { AmountField } from './AmountField';
import { FxBox } from './FxBox';
import { fxBoxKey, pickExpenseCurrency } from './fxReset';
import { fxDayOf } from './fxPreview';
import {
  DETAIL_ICON_SIZE,
  DateRow,
  RepeatRow,
  useCategoryActions,
  useRepeatFooter,
} from './DetailRows';
import { groupField, groupFieldLabel } from './groupFieldView';
import { GroupPickerSheet, useGroupPicker } from './GroupPickerSheet';
import { ReceiptRow } from './ReceiptRow';
import { PayersSheet } from './PayersSheet';
import { SplitEditorSheet } from './SplitEditorSheet';
import { ForYouLine, SplitAvatars, SplitSentence } from './WhoPaid';
import { translateDefaultSplitNote } from '@/i18n/shared';

const DETAIL_INSET = rowInset(DETAIL_ICON_SIZE);

/**
 * The iPhone add/edit expense form (E1): the amount and its conversion, what for and with whom,
 * date / repeat / receipt, then who paid and what it means for you. Android has its own,
 * AddExpenseForm.android.tsx, with the same content.
 */
export const AddExpenseForm: React.FC<{
  expenseId: string | undefined;
  isAmountTooLarge: boolean;
  /** Focused when Save finds the amount or the description missing. */
  amountRef?: RefObject<TextInputInstance | null>;
  descriptionRef?: RefObject<TextInputInstance | null>;
}> = ({ expenseId, isAmountTooLarge, amountRef, descriptionRef }) => {
  const { t } = useTranslation();
  const [currencyOpen, setCurrencyOpen] = useState(false);

  const currentUser = useAddExpenseStore((s) => s.currentUser);
  const category = useAddExpenseStore((s) => s.category);
  const categoryActions = useCategoryActions();
  const openGroupPicker = useGroupPicker((s) => s.setOpen);
  const participants = useAddExpenseStore((s) => s.participants);
  const group = useAddExpenseStore((s) => s.group);
  const currency = useAddExpenseStore((s) => s.currency);
  const description = useAddExpenseStore((s) => s.description);
  const defaultSplitHint = useAddExpenseStore((s) => s.defaultSplitHint);
  const splitType = useAddExpenseStore((s) => s.splitType);
  const isWaitingForInvite = useAddExpenseStore(isSplitWaitingForInvite);
  const payers = useAddExpenseStore((s) => s.payers);
  const amount = useAddExpenseStore((s) => s.amount);
  const noPayer = useAddExpenseStore(hasNoPayer);
  const { setDescription, setCategory, setSplitScreenOpen } = useAddExpenseStore((s) => s.actions);
  const preferredCurrency = useAddExpenseStore((s) => s.preferredCurrency);
  const recentCurrencies = useRecentCurrencies((s) => s.recent);
  const rememberCurrency = useRecentCurrencies((s) => s.remember);
  const repeatFooter = useRepeatFooter();
  const expenseDate = useAddExpenseStore((s) => s.expenseDate);
  const fxManualRate = useAddExpenseStore((s) => s.fxManualRate);
  const setFxManualRate = useAddExpenseStore((s) => s.actions.setFxManualRate);
  // The currency it settles in: the group's, the one an edit was saved in, or the main one
  const fxTarget = useAddExpenseStore(getFxTarget);
  const fxDay = fxDayOf(expenseDate);
  const fxStatus = useFxStatus(currency, fxTarget, fxDay, fxManualRate);

  // Only this expense's currency: the main currency is set in Account (web call 19)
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

  // What several people paid no longer adding up (e.g. after changing the amount), or nobody
  // chosen after everyone who paid left: said under "Paid by" until it's fixed.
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

  const groupState = groupField({
    group,
    participants,
    currentUserId: currentUser?.id ?? -1,
    isEditing: !!expenseId,
  });
  const isGroupLocked = 'empty' !== groupState.kind && groupState.locked;
  const groupLabel = groupFieldLabel(groupState, (key, values) =>
    String(t(key as never, values as never)),
  );

  return (
    <>
      <AmountField
        ref={amountRef}
        isAmountTooLarge={isAmountTooLarge}
        autoFocus={!expenseId}
        onPressCurrency={() => setCurrencyOpen(true)}
        conversion={
          <FxBox
            key={fxBoxKey(currency, fxTarget)}
            embedded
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
        }
      />
      <Section
        separatorInset={rowInset(SETTINGS_ICON_SIZE)}
        footer={isGroupLocked ? t('web.add.group_locked') : undefined}
        style={styles.section}
      >
        <View style={styles.what}>
          <PopUpButton
            title={t('expense.choose_category')}
            indicator={false}
            value={
              <View
                accessible
                accessibilityRole="button"
                accessibilityLabel={t('expense.choose_category')}
              >
                <SettingsIcon color="indigo">
                  {(tint) => <CategoryIcon category={category} color={tint} size={17} />}
                </SettingsIcon>
              </View>
            }
            actions={categoryActions}
            onSelect={setCategory}
          />
          <TextInput
            ref={descriptionRef}
            value={description}
            onChangeText={setDescription}
            placeholder={t('expense.description_placeholder')}
            placeholderTextColor={colors.placeholder}
            selectionColor={colors.tint}
            cursorColor={colors.tint}
            returnKeyType="done"
            submitBehavior="blurAndSubmit"
            autoCapitalize="sentences"
            accessibilityLabel={t('droid.what_for')}
            style={styles.description}
          />
        </View>
        <ListRow
          left={
            <SettingsIcon
              color="indigo"
              name={'people' === groupState.kind ? icons.person : icons.groups}
            />
          }
          title={
            <Text color={'empty' === groupState.kind ? 'placeholder' : 'label'} numberOfLines={1}>
              {groupLabel}
            </Text>
          }
          right={
            <Icon
              name={isGroupLocked ? icons.lock : icons.popUp}
              size={isGroupLocked ? 16 : 12}
              color={colors.secondaryLabel}
            />
          }
          disabled={isGroupLocked}
          onPress={() => openGroupPicker(true)}
          accessibilityLabel={`${t('droid.group_field')}: ${groupLabel}`}
        />
      </Section>
      <Section footer={repeatFooter} separatorInset={DETAIL_INSET} style={styles.section}>
        <DateRow />
        {/* Payments don't repeat, and expenses several people paid don't yet. */}
        {SplitType.SETTLEMENT === splitType || payers?.length ? null : <RepeatRow />}
        <ReceiptRow isEditing={!!expenseId} />
      </Section>
      <Section>
        <ListRow
          left={<SplitAvatars />}
          title={<SplitSentence />}
          accessory="chevron"
          onPress={() => setSplitScreenOpen(true)}
        />
        <ForYouLine inCard />
      </Section>
      {payersNote || isWaitingForInvite || defaultSplitNote ? (
        <Text
          variant="footnote"
          color={payersNote ? 'negative' : 'secondaryLabel'}
          style={styles.note}
        >
          {payersNote ?? (isWaitingForInvite ? t('expense.split_waiting') : defaultSplitNote)}
        </Text>
      ) : null}

      <CurrencySheet
        visible={currencyOpen}
        value={currency}
        recent={recentCurrencies}
        pinned={pinnedCurrency}
        onChange={onChangeCurrency}
        onClose={() => setCurrencyOpen(false)}
      />
      <GroupPickerSheet isEditing={!!expenseId} />
      <SplitEditorSheet />
      <PayersSheet />
    </>
  );
};

const styles = StyleSheet.create({
  section: { marginBottom: spacing[4] },
  what: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    minHeight: layout.rowMinHeight,
    paddingHorizontal: layout.rowPadding,
  },
  description: {
    ...typography.body,
    lineHeight: undefined,
    flex: 1,
    minHeight: layout.rowMinHeight,
    color: colors.label,
  },
  // Under the card, whose own margin is for the next one
  note: {
    marginTop: -spacing[4],
    marginBottom: spacing[6],
    paddingHorizontal: layout.sectionMargin + layout.rowPadding,
  },
});
