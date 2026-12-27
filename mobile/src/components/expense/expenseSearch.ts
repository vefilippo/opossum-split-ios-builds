import { type TFunction } from 'i18next';

import { type Translate } from '~/utils/expenseSearch';

/**
 * The shared search (~/utils/expenseSearch) names categories and settlements with the website's
 * keys; this reads them from the app's catalog: `categories.<k>` → `expense.categories.<k>`,
 * `expense_search.<k>` → `web.search.<k>`.
 */
export const searchTranslate =
  (t: TFunction): Translate =>
  (key) => {
    if (key.startsWith('categories.')) {
      return String(t(`expense.${key}` as never));
    }
    if (key.startsWith('expense_search.')) {
      return String(t(`web.search.${key.slice('expense_search.'.length)}` as never));
    }
    return String(t(key as never));
  };
