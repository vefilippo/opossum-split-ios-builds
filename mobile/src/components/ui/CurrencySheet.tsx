import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SectionList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CURRENCIES } from '~/lib/currency';

import { byHand, pickerSections } from '@/lib/fx/pickerSections';
import { haptics } from '@/lib/haptics';
import { layout, spacing } from '@/theme/tokens';

import { Button } from './Button';
import { ListRow, Separator } from './ListRow';
import { SearchField } from './SearchField';
import { Sheet } from './Sheet';
import { Text } from './Text';

const NO_RECENT: string[] = [];

export interface CurrencySheetProps {
  visible: boolean;
  value: string;
  /** Codes to list first, newest first. */
  recent?: string[];
  /** The currency that matters here (the group's or the main one), listed first (call 10). */
  pinned?: { code: string; kind: 'group' | 'main' };
  /**
   * A setting with consequences (Account, a group's currency): the sheet keeps Cancel / Save and
   * says what changing it does (B1 call 10). Without it a tap picks and closes.
   */
  confirm?: { title: string; subtitle: string; saveLabel?: (code: string) => string };
  onChange: (code: string) => void;
  onClose: () => void;
}

/** Every currency the server accepts in a searchable list, recently used ones first. */
export const CurrencySheet: React.FC<CurrencySheetProps> = ({
  visible,
  value,
  recent = NO_RECENT,
  pinned,
  confirm,
  onChange,
  onClose,
}) => {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const selected = picked ?? value;

  const sections = useMemo(
    () =>
      pickerSections({
        pinned,
        recent,
        all: CURRENCIES.map((currency) => currency.code),
        query,
        nameOf: (code) => CURRENCIES.find((currency) => currency.code === code)?.name ?? code,
      }).map((section) => ({
        key: section.key,
        title: t(section.title),
        data: section.codes.flatMap((code) =>
          CURRENCIES.filter((currency) => currency.code === code),
        ),
      })),
    [query, recent, pinned, t],
  );
  const showsByHand = sections.some((section) =>
    section.data.some((currency) => byHand(currency.code)),
  );

  const close = () => {
    setQuery('');
    setPicked(null);
    onClose();
  };

  const pick = (code: string) => {
    haptics.selection();
    if (confirm) {
      setPicked(code);
      return;
    }
    onChange(code);
    close();
  };

  const save = () => {
    if (selected !== value) {
      onChange(selected);
    }
    close();
  };

  return (
    <Sheet
      visible={visible}
      onClose={close}
      title={confirm?.title ?? t('fx.picker.title')}
      size="large"
      padded={false}
    >
      {confirm ? (
        <Text variant="footnote" color="secondaryLabel" style={styles.subtitle}>
          {confirm.subtitle}
        </Text>
      ) : null}
      <View style={styles.search}>
        <SearchField
          value={query}
          onChangeText={setQuery}
          placeholder={t('fx.picker.search')}
          autoCapitalize="none"
          accessibilityLabel={t('fx.picker.search')}
        />
      </View>
      <SectionList
        style={styles.list}
        sections={sections}
        keyExtractor={(currency) => currency.code}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        // The sheet's background is the system's (glass on iOS 26), which no color token matches,
        // so headers stay transparent and scroll with the list.
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ paddingBottom: insets.bottom }}
        ItemSeparatorComponent={Separator}
        renderSectionHeader={({ section }) =>
          section.title ? (
            <Text variant="footnote" weight="semibold" style={styles.heading}>
              {section.title}
            </Text>
          ) : null
        }
        renderItem={({ item }) => (
          <ListRow
            title={item.name}
            subtitle={byHand(item.code) ? `${item.code} · ${t('fx.picker.tag.hand')}` : item.code}
            accessory={selected === item.code ? 'checkmark' : undefined}
            onPress={() => pick(item.code)}
          />
        )}
        ListFooterComponent={
          showsByHand ? (
            <Text variant="footnote" color="secondaryLabel" style={styles.note}>
              {t('fx.picker.note')}
            </Text>
          ) : undefined
        }
        ListEmptyComponent={
          <Text color="secondaryLabel" align="center" style={styles.empty}>
            {t('currency.none')}
          </Text>
        }
      />
      {confirm ? (
        <View style={[styles.actions, { paddingBottom: insets.bottom + spacing[2] }]}>
          <Button title={t('common.cancel')} variant="plain" onPress={close} />
          <Button
            title={confirm.saveLabel ? confirm.saveLabel(selected) : t('account.save')}
            onPress={save}
          />
        </View>
      ) : null}
    </Sheet>
  );
};

const styles = StyleSheet.create({
  search: {
    paddingHorizontal: layout.rowPadding,
    paddingBottom: spacing[2],
  },
  list: {
    flex: 1,
  },
  heading: {
    paddingHorizontal: layout.rowPadding,
    paddingTop: spacing[3],
    paddingBottom: spacing[1],
  },
  subtitle: {
    paddingHorizontal: layout.rowPadding,
    paddingBottom: spacing[2],
  },
  note: {
    paddingHorizontal: layout.rowPadding,
    paddingVertical: spacing[3],
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing[2],
    paddingHorizontal: layout.rowPadding,
    paddingTop: spacing[2],
  },
  empty: {
    padding: spacing[8],
  },
});
