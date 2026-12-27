import { router, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView, StyleSheet } from 'react-native';

import { useCurrentUser } from '@/components/expense';
import { ExpenseDetails } from '@/components/expense-detail/ExpenseDetails';
import { canDeleteExpense, canEditExpense } from '@/components/expense-detail/expenseDetail';
import { useDeleteExpense } from '@/components/expense-detail/useDeleteExpense';
import { NotOnPhone, UpdatedLine } from '@/components/offline';
import {
  EmptyState,
  FullScreenSpinner,
  type HeaderAction,
  HeaderActions,
  Text,
  icons,
} from '@/components/ui';
import { api } from '@/lib/api';
import { goBackOr } from '@/lib/navigation';
import { useNeedsConnection } from '@/lib/offline/useNeedsConnection';
import { useNotOnPhone } from '@/lib/offline/useNotOnPhone';
import { useUpdatedLabel } from '@/lib/offline/useUpdatedAt';
import { colors, layout, spacing } from '@/theme/tokens';

/**
 * Expense details for group and non-group expenses, like the web's /expenses/[expenseId] and
 * /groups/[groupId]/expenses/[expenseId]. `user.getExpenseDetails` lets group members see any
 * expense of their group, so the optional `groupId` param isn't needed to load it.
 */
const ExpenseDetail = () => {
  const { t } = useTranslation();
  const { expenseId } = useLocalSearchParams<{ expenseId: string; groupId?: string }>();
  const user = useCurrentUser();
  const expenseQuery = api.user.getExpenseDetails.useQuery({ expenseId });
  const { confirmDelete, deleting } = useDeleteExpense(() => goBackOr());
  // Both only work online
  const { disabled: noConnection, reason } = useNeedsConnection();
  const notOnPhone = useNotOnPhone(expenseQuery);
  const updated = useUpdatedLabel(expenseQuery.dataUpdatedAt, expenseQuery.isError);

  const expense = expenseQuery.data;
  const userId = user?.id;
  const canEdit = !!expense && canEditExpense(expense);
  const canDelete = !!expense && undefined !== userId && canDeleteExpense(expense, userId);

  const actions: HeaderAction[] = [
    ...(canEdit
      ? [
          {
            label: t('expense.detail.edit'),
            icon: icons.edit,
            disabled: noConnection,
            onPress: () => router.push({ pathname: '/add', params: { expenseId } }),
          },
        ]
      : []),
    ...(canDelete
      ? [
          {
            label: t('common.more'),
            icon: icons.more,
            loading: deleting,
            menu: [
              {
                label: t('expense.detail.delete'),
                icon: icons.trash,
                destructive: true,
                disabled: noConnection,
                hint: reason,
                onPress: () => confirmDelete(expenseId),
              },
            ],
          },
        ]
      : []),
  ];

  const isNotFound = 'NOT_FOUND' === expenseQuery.error?.data?.code;

  const content = (() => {
    if (expense && undefined !== userId) {
      return (
        <>
          <UpdatedLine label={updated} />
          {/* The greyed buttons are in the header, with no room for the reason */}
          {noConnection && actions.length ? (
            <Text variant="footnote" color="secondaryLabel" style={styles.reason}>
              {t('offline.needs_connection_expense')}
            </Text>
          ) : null}
          <ExpenseDetails expense={expense} userId={userId} />
        </>
      );
    }

    if (notOnPhone) {
      return <NotOnPhone kind="expense" />;
    }

    if (expenseQuery.isError) {
      return isNotFound ? (
        <EmptyState
          icon={icons.receipt}
          title={t('expense.detail.not_found')}
          description={t('expense.detail.not_found_description')}
        />
      ) : (
        <EmptyState
          icon={icons.error}
          title={t('expense.detail.load_failed')}
          description={expenseQuery.error.message}
          actionLabel={t('common.retry')}
          onAction={() => void expenseQuery.refetch()}
        />
      );
    }

    return <FullScreenSpinner grouped />;
  })();

  return (
    <>
      {/* Scrolls under the transparent header (overrides the layout's opaque header) */}
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={
          <RefreshControl
            enabled={!noConnection}
            refreshing={expenseQuery.isRefetching && !noConnection}
            onRefresh={() => void (noConnection || expenseQuery.refetch())}
          />
        }
      >
        {content}
      </ScrollView>
      {actions.length ? <HeaderActions actions={actions} /> : null}
    </>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.groupedBackground,
  },
  content: {
    flexGrow: 1,
  },
  reason: {
    marginHorizontal: layout.sectionMargin + spacing[1],
    marginBottom: spacing[2],
  },
});

export default ExpenseDetail;
