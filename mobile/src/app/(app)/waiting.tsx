import React, { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView, StyleSheet } from 'react-native';

import {
  DamagedNotice,
  WaitingItems,
  useWaitingSheet,
  waitingSections,
} from '@/components/offline';
import { EmptyState, Text, icons, toast } from '@/components/ui';
import { useOutbox } from '@/lib/offline/useOutbox';
import { useHasNoConnection, useIsOffline } from '@/lib/offline/useUpdatedAt';
import { colors, layout, spacing } from '@/theme/tokens';

/** "Waiting to send": every expense and payment still on this phone, what needs fixing first. */
const Waiting = () => {
  const { t } = useTranslation();
  const offline = useIsOffline();
  const items = useOutbox((state) => state.items);
  const damaged = useOutbox((state) => state.damaged);
  const dismissDamaged = useOutbox((state) => state.dismissDamaged);
  const { toFix, queue } = useMemo(() => waitingSections(items), [items]);
  const { open, sheet } = useWaitingSheet();
  const noConnection = useHasNoConnection();
  const flush = useOutbox((state) => state.flush);
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(() => {
    if (noConnection) {
      return;
    }
    setRefreshing(true);
    void flush('manual').finally(() => setRefreshing(false));
  }, [flush, noConnection]);

  const closeDamaged = () => {
    dismissDamaged().catch(() => toast.error(t('common.something_went_wrong')));
  };

  return (
    <>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        // Scrolls under the transparent header.
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={
          <RefreshControl
            enabled={!noConnection}
            refreshing={refreshing && !noConnection}
            onRefresh={onRefresh}
          />
        }
      >
        {damaged ? <DamagedNotice onClose={closeDamaged} /> : null}
        {/* About the items that send themselves: untrue for those that were refused */}
        {queue.length ? (
          <Text variant="subheadline" color="secondaryLabel" style={styles.lead}>
            {offline ? t('offline.list_offline') : t('offline.list_online')}
          </Text>
        ) : null}
        <WaitingItems items={toFix} title={t('offline.section_fix')} onOpen={open} />
        <WaitingItems
          items={queue}
          title={toFix.length ? t('offline.section_queue') : undefined}
          onOpen={open}
        />
        {/* With a damaged file, "everything has been sent" may not be true */}
        {items.length || damaged ? null : (
          <EmptyState icon={icons.check} title={t('offline.list_empty')} />
        )}
      </ScrollView>
      {sheet}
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
    paddingTop: spacing[2],
    paddingBottom: spacing[12],
  },
  lead: {
    marginHorizontal: layout.sectionMargin + spacing[1],
    marginBottom: spacing[4],
  },
});

export default Waiting;
