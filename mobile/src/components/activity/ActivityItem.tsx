import { SplitType } from '@prisma/client';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { CategoryIcon, EXPENSE_ICON_SIZE, openExpense } from '@/components/expense';
import { Avatar, Icon, ListRow, MoneyWithWord, Text, icons } from '@/components/ui';
import { type RouterOutputs } from '@/lib/api';
import { shortDate } from '@/lib/dates';
import { formatMoney, formatSignedMoney } from '@/lib/money';
import { colors, radii, spacing } from '@/theme/tokens';

import { activityRow } from './activityRow';

export type ActivityEntry = RouterOutputs['user']['getActivity']['items'][number];

export interface ActivityItemProps {
  entry: ActivityEntry;
  currentUserId: number;
}

/**
 * One line of the activity feed, worded as the website's src/pages/activity.tsx: the expense,
 * who paid and where (with "added on …" when entered late), and what it means for you.
 */
export const ActivityItem: React.FC<ActivityItemProps> = ({ entry, currentUserId }) => {
  const { t, i18n } = useTranslation();
  const { expense } = entry;
  const isSettlement = SplitType.SETTLEMENT === expense.splitType;
  const isDeleted = !!expense.deletedBy;
  const row = activityRow(entry, currentUserId, t, {
    money: (cents, currency, keepMinus) =>
      keepMinus ? formatSignedMoney(cents, currency) : formatMoney(cents, currency),
    date: (date) => shortDate(date, i18n.language),
  });

  const right = (() => {
    switch (row.right.type) {
      case 'plain':
        return (
          <Text variant="headline" tabular>
            {formatMoney(row.right.cents, row.right.currency)}
          </Text>
        );
      case 'deleted':
        return (
          <View style={styles.chip}>
            <Text variant="caption1" weight="bold" color="secondaryLabel">
              {t('web.activity.deleted')}
            </Text>
          </View>
        );
      case 'notInvolved':
        return (
          <Text variant="footnote" color="secondaryLabel">
            {t('web.money.not_involved')}
          </Text>
        );
      default:
        return (
          <MoneyWithWord
            cents={row.right.cents}
            currency={row.right.currency}
            kind={row.right.kind}
            name={row.right.name}
          />
        );
    }
  })();

  const tile = (() => {
    if (isDeleted) {
      return <Icon name={icons.trash} size={17} color={colors.tertiaryLabel} />;
    }

    if (isSettlement) {
      return <Icon name={icons.settle} size={17} color={colors.positive} weight="semibold" />;
    }

    return <CategoryIcon category={expense.category} color={colors.secondaryLabel} size={19} />;
  })();

  return (
    <ListRow
      onPress={() => openExpense({ id: expense.id, groupId: expense.groupId })}
      left={
        // iPhone: who paid (E1); what kind of expense it is stays on its page
        'ios' === Platform.OS && !isDeleted && !isSettlement ? (
          <Avatar
            name={expense.paidByUser.name}
            email={expense.paidByUser.email}
            size={EXPENSE_ICON_SIZE}
          />
        ) : (
          <View style={[styles.tile, isSettlement && !isDeleted ? styles.round : null]}>
            {tile}
          </View>
        )
      }
      title={
        <Text
          numberOfLines={2}
          weight="semibold"
          color={isDeleted ? 'secondaryLabel' : 'label'}
          style={isDeleted ? styles.strike : undefined}
        >
          {row.title}
          {expense.recurringId ? ' ' : ''}
          {expense.recurringId ? (
            <Icon
              name={icons.repeat}
              size={13}
              color={colors.secondaryLabel}
              accessibilityLabel={t('web.activity.repeats')}
            />
          ) : null}
        </Text>
      }
      subtitle={
        <Text variant="footnote" color="secondaryLabel" numberOfLines={3}>
          {row.meta}
        </Text>
      }
      right={right}
    />
  );
};

const styles = StyleSheet.create({
  tile: {
    width: EXPENSE_ICON_SIZE,
    height: EXPENSE_ICON_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.md,
    borderCurve: 'continuous',
    backgroundColor: colors.tertiaryFill,
  },
  round: {
    borderRadius: EXPENSE_ICON_SIZE / 2,
  },
  strike: {
    textDecorationLine: 'line-through',
  },
  chip: {
    height: 24,
    justifyContent: 'center',
    paddingHorizontal: spacing[2],
    borderRadius: radii.full,
    backgroundColor: colors.fill,
  },
});
