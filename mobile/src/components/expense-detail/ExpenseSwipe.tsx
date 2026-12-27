import { router } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { type SwipeAction, SwipeActions, icons } from '@/components/ui';

import { canDeleteExpense, canEditExpense } from './expenseDetail';
import { useDeleteExpense } from './useDeleteExpense';

type SwipeExpense = Parameters<typeof canDeleteExpense>[0] & { id: string; splitType: string };

/**
 * iPhone: swipe an expense left to edit or delete it (E1 call 9). A shortcut: both are on the
 * expense's page too. Android shows the row as it is.
 */
export const ExpenseSwipe: React.FC<{
  expense: SwipeExpense;
  userId: number;
  /** Off in an archived group and without a connection. */
  enabled: boolean;
  children: React.ReactNode;
}> = ({ expense, userId, enabled, children }) => {
  const { t } = useTranslation();
  const { confirmDelete, deleting } = useDeleteExpense();
  const actions: SwipeAction[] = [
    ...(canEditExpense(expense)
      ? [
          {
            label: t('expense.detail.edit'),
            icon: icons.edit,
            color: 'indigo' as const,
            onPress: () => router.push({ pathname: '/add', params: { expenseId: expense.id } }),
          },
        ]
      : []),
    ...(canDeleteExpense(expense, userId)
      ? [
          {
            label: t('expense.detail.delete'),
            icon: icons.trash,
            color: 'destructive' as const,
            onPress: () => confirmDelete(expense.id),
          },
        ]
      : []),
  ];

  return (
    <SwipeActions actions={actions} enabled={enabled && !deleting}>
      {children}
    </SwipeActions>
  );
};
