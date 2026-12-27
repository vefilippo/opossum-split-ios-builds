import { useTranslation } from 'react-i18next';

import { toast } from '@/components/ui';
import { api } from '@/lib/api';
import { confirmAction } from '@/lib/dialogs';
import { haptics } from '@/lib/haptics';

/** Asks, then deletes an expense and refreshes everything it counted in. */
export const useDeleteExpense = (onDeleted?: () => void) => {
  const { t } = useTranslation();
  const utils = api.useUtils();
  const mutation = api.user.deleteExpense.useMutation();

  const confirmDelete = (expenseId: string) => {
    haptics.warning();
    confirmAction({
      destructive: true,
      title: t('expense.detail.delete_title'),
      message: t('expense.detail.delete_message'),
      confirmLabel: t('expense.detail.delete_confirm'),
      cancelLabel: t('common.cancel'),
      onConfirm: () =>
        mutation.mutate(
          { expenseId },
          {
            onSuccess: () => {
              Promise.all([
                utils.user.invalidate(),
                utils.group.invalidate(),
                utils.recurring.invalidate(),
              ]).catch(console.error);
              toast.success(t('expense.detail.deleted'));
              onDeleted?.();
            },
            onError: (error) => toast.error(error.message || t('expense.detail.delete_failed')),
          },
        ),
    });
  };

  return { confirmDelete, deleting: mutation.isLoading };
};
