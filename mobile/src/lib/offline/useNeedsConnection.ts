import { useTranslation } from 'react-i18next';

import { useHasNoConnection } from './useUpdatedAt';

/**
 * For actions that only work online: they stay visible, greyed, with the reason under them.
 * `disabled` goes to the button or row, `reason` to its subtitle (undefined while online).
 */
export const useNeedsConnection = () => {
  const { t } = useTranslation();
  const disabled = useHasNoConnection();
  return { disabled, reason: disabled ? t('offline.needs_connection') : undefined };
};
