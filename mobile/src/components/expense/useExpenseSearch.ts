import { startTransition, useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  type ExpenseFilter,
  type SearchableExpense,
  createExpenseFilter,
  getFilterOptions,
} from '~/utils/expenseSearch';

import { searchTranslate } from './expenseSearch';

/**
 * Search and category filter state for an expense list, as the website's useExpenseSearch
 * (src/components/Expense/ExpenseSearch.tsx). Pass a stable `expenses` array and `getOtherText`
 * (useMemo/useCallback): the search text is rebuilt when either changes. Amounts typed are read
 * in the UI language ("42,12" in Italian).
 */
export const useExpenseSearch = <T extends SearchableExpense>(
  expenses: T[] | undefined,
  getOtherText?: (expense: T) => (string | null | undefined)[],
) => {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const translate = useMemo(() => searchTranslate(t), [t]);
  const [filter, setFilterNow] = useState<ExpenseFilter>({ query: '', category: null });
  // Changing it remounts the search bar, emptying its own text
  const [resetKey, setResetKey] = useState(0);

  const options = useMemo(() => getFilterOptions(expenses ?? [], translate), [expenses, translate]);
  const applyFilter = useMemo(
    () => (expenses ? createExpenseFilter(expenses, translate, getOtherText, locale) : undefined),
    [expenses, translate, getOtherText, locale],
  );
  const filtered = useMemo(() => applyFilter?.(filter), [applyFilter, filter]);

  // The list re-renders in the background while typing stays instant
  const setFilter = useCallback((next: ExpenseFilter) => {
    startTransition(() => setFilterNow(next));
  }, []);

  const clear = useCallback(() => {
    setFilterNow({ query: '', category: null });
    setResetKey((key) => key + 1);
  }, []);

  return {
    filter,
    setFilter,
    clear,
    resetKey,
    options,
    filtered,
    isFiltering: '' !== filter.query.trim() || null !== filter.category,
  };
};
