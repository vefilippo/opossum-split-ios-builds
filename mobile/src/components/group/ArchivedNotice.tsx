import React from 'react';
import { useTranslation } from 'react-i18next';

import { Icon, ListRow, Section, Spinner, icons } from '@/components/ui';
import { useNeedsConnection } from '@/lib/offline/useNeedsConnection';
import { colors } from '@/theme/tokens';

/** An archived group is read-only: says so, with the way back. */
export const ArchivedNotice: React.FC<{ onUnarchive: () => void; loading: boolean }> = ({
  onUnarchive,
  loading,
}) => {
  const { t } = useTranslation();
  const { disabled: offline, reason } = useNeedsConnection();

  return (
    <Section footer={t('groups.archived_notice')}>
      <ListRow
        left={<Icon name={icons.unarchive} color={colors.tint} />}
        title={t('groups.unarchive')}
        action
        subtitle={reason}
        disabled={offline || loading}
        right={loading ? <Spinner /> : undefined}
        onPress={onUnarchive}
      />
    </Section>
  );
};
