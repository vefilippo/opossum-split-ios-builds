import React from 'react';
import { type ViewStyle } from 'react-native';

import { EXPENSE_ICON_SIZE } from '@/components/expense';
import { Section, rowInset } from '@/components/ui';
import { type OutboxItem } from '@/lib/offline/types';

import { WaitingItemRow } from './WaitingItemRow';

export interface WaitingItemsProps {
  items: OutboxItem[];
  title?: string;
  /** Off on the group's or friend's own page. */
  showGroup?: boolean;
  /** `open` of `useWaitingSheet`. */
  onOpen: (key: string) => void;
  style?: ViewStyle;
}

/** The items still on this phone, in a section of their own. Nothing without items. */
export const WaitingItems: React.FC<WaitingItemsProps> = ({
  items,
  title,
  showGroup = true,
  onOpen,
  style,
}) =>
  items.length ? (
    <Section header={title} separatorInset={rowInset(EXPENSE_ICON_SIZE)} style={style}>
      {items.map((item) => (
        <WaitingItemRow
          key={item.key}
          item={item}
          showGroup={showGroup}
          onPress={() => onOpen(item.key)}
        />
      ))}
    </Section>
  ) : null;
