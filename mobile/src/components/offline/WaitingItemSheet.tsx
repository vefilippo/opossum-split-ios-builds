import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { Button, Separator, Sheet, Text } from '@/components/ui';
import { type OutboxItem } from '@/lib/offline/types';
import { spacing } from '@/theme/tokens';

import { NoteBox } from './NoteBox';
import { STATE_ICONS } from './offlineIcons';
import {
  type SheetAction,
  sheetActions,
  sheetNotice,
  sheetRows,
  waitingAmount,
  waitingText,
} from './waitingText';

/** A large button and the gap above it. */
const ACTION_HEIGHT = 52 + spacing[2];

export interface WaitingItemSheetProps {
  /** The sheet is open while there is an item. */
  item: OutboxItem | null;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onRetry: () => void;
  /** Sends an item refused for its photo without it. */
  onRemovePhoto?: () => void;
}

/**
 * A waiting item in full: what it is, where it stands and what can be done. While it is being sent
 * or checked nothing can be changed, so it only closes.
 */
export const WaitingItemSheet: React.FC<WaitingItemSheetProps> = ({
  item,
  onClose,
  onEdit,
  onDelete,
  onRetry,
  onRemovePhoto,
}) => {
  const { t, i18n } = useTranslation();
  const { height } = useWindowDimensions();
  // Keeps the last item on show while the sheet slides away
  const [shown, setShown] = useState(item);
  if (item && item !== shown) {
    setShown(item);
  }

  const content = (current: OutboxItem) => {
    const lang = i18n.language;
    const refused = 'refused' === current.state;
    const actions = sheetActions(current, { canRemovePhoto: !!onRemovePhoto });
    const handlers: Record<SheetAction, (() => void) | undefined> = {
      edit: onEdit,
      retry: onRetry,
      remove_photo: onRemovePhoto,
      delete: onDelete,
      close: onClose,
    };
    const notice = (
      <NoteBox icon={STATE_ICONS[current.state]} alert={refused} {...sheetNotice(current, t)} />
    );
    // The mockups put what needs reading first, and the plain "still on this phone" last
    const noticeFirst = refused || 'unconfirmed' === current.state;

    return (
      <>
        <ScrollView
          style={[
            styles.scroll,
            { maxHeight: Math.max(height * 0.8 - actions.length * ACTION_HEIGHT, 160) },
          ]}
          contentContainerStyle={styles.content}
        >
          <View>
            <Text variant="title2" accessibilityRole="header">
              {waitingText(current, t, lang).title}
            </Text>
            <Text variant="title1" weight="bold" tabular>
              {waitingAmount(current, lang)}
            </Text>
          </View>
          {noticeFirst ? notice : null}
          <View>
            {sheetRows(current, t, lang).map(({ label, value }, index) => (
              <React.Fragment key={label}>
                {0 < index ? <Separator inset={0} /> : null}
                <View style={styles.row} accessible accessibilityLabel={`${label}: ${value}`}>
                  <Text variant="callout" color="secondaryLabel">
                    {label}
                  </Text>
                  <Text variant="callout" align="right" style={styles.value}>
                    {value}
                  </Text>
                </View>
              </React.Fragment>
            ))}
          </View>
          {noticeFirst ? null : notice}
        </ScrollView>
        <View style={styles.actions}>
          {actions.map((action, index) => (
            <Button
              key={action}
              title={t(`offline.${action}`)}
              accessibilityLabel={t(`offline.${action}`)}
              variant={
                'delete' === action
                  ? 'destructive'
                  : 0 === index && 'close' !== action
                    ? 'filled'
                    : 'gray'
              }
              size="large"
              fullWidth
              onPress={handlers[action]}
            />
          ))}
        </View>
      </>
    );
  };

  return (
    <Sheet visible={null !== item} onClose={onClose}>
      {shown ? content(shown) : null}
    </Sheet>
  );
};

const styles = StyleSheet.create({
  // The sheet fits its content, up to the screen; the buttons stay in view
  scroll: {
    flexGrow: 0,
  },
  content: {
    gap: spacing[4],
    paddingBottom: spacing[4],
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing[4],
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[4],
  },
  value: {
    flexShrink: 1,
  },
  actions: {
    gap: spacing[2],
  },
});
