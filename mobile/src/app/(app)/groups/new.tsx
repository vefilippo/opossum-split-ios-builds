import { router } from 'expo-router';
import React, { useReducer, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, type TextInputInstance, View } from 'react-native';

import { useCurrentUser } from '@/components/expense';
import {
  Button,
  CurrencySheet,
  Input,
  ListRow,
  ModalHeader,
  Screen,
  Section,
  Sheet,
  Text,
  toast,
} from '@/components/ui';
import { api } from '@/lib/api';
import { showMessage } from '@/lib/dialogs';
import { getCurrency } from '@/lib/money';
import { useConfirmDiscard } from '@/lib/navigation';
import { useNeedsConnection } from '@/lib/offline/useNeedsConnection';
import { getErrorMessage, runGuarded } from '@/lib/submitGuard';
import { useSubmitGuard } from '@/lib/useSubmitGuard';
import { useKeyboardInset } from '@/lib/useKeyboardInset';
import { spacing } from '@/theme/tokens';

/** Create a group, like the web's src/components/group/CreateGroup.tsx drawer. */
const NewGroup = () => {
  const { t } = useTranslation();
  const user = useCurrentUser();
  const utils = api.useUtils();
  const createGroup = api.group.create.useMutation();
  const [name, setName] = useState('');
  const nameRef = useRef<TextInputInstance>(null);
  const submitGuard = useSubmitGuard();
  const { disabled: offline, reason } = useNeedsConnection();
  const [currency, setCurrency] = useState<string | undefined>();
  const [pickerOpen, setPickerOpen] = useState(false);
  // Every new group starts in the creator's main currency (0.8 call 2); EUR by default.
  const mainCurrency = getCurrency(user?.currency ?? '')?.code ?? 'EUR';
  const groupCurrency = currency ?? mainCurrency;
  const currencyName = getCurrency(groupCurrency)?.name;
  const [sheetKey, reopen] = useReducer((n: number) => n + 1, 0);
  const allowClose = useConfirmDiscard('' !== name.trim() || undefined !== currency, reopen);
  const keyboardInset = useKeyboardInset();

  const create = async () => {
    // The keyboard's Done gets here too
    if (offline) {
      return false;
    }
    const trimmed = name.trim();
    if ('' === trimmed) {
      showMessage(t('common.cant_save'), t('groups.name_missing'), t('common.ok'), () =>
        nameRef.current?.focus(),
      );
      return false;
    }

    const group = await createGroup.mutateAsync({ name: trimmed, currency: groupCurrency });
    void utils.group.getAllGroupsWithBalances.invalidate();
    void utils.group.getAllGroups.invalidate();
    allowClose();
    router.dismiss();
    router.push({ pathname: '/groups/[groupId]', params: { groupId: String(group.id) } });
    return true;
  };

  // Guarded so a second tap before the next render is ignored. Any failure makes Create work again.
  const onSubmit = () =>
    void runGuarded(submitGuard, create, (error) =>
      toast.error(getErrorMessage(error, t('common.something_went_wrong'))),
    );

  const currencySheet = (
    <CurrencySheet
      visible={pickerOpen}
      value={groupCurrency}
      pinned={{ code: mainCurrency, kind: 'main' }}
      onChange={setCurrency}
      onClose={() => setPickerOpen(false)}
    />
  );

  // Android: a bottom sheet (B1 shot groups-new), Create at its bottom, above the keyboard
  if ('android' === Platform.OS) {
    return (
      <Sheet
        // "Keep editing" after the sheet was swiped away: it mounts again (see useConfirmDiscard)
        key={sheetKey}
        visible
        onClose={() => router.back()}
        padded={false}
      >
        <View style={styles.sheet}>
          <Text variant="title2" weight="bold" accessibilityRole="header">
            {t('droid.new_group')}
          </Text>
          <Input
            ref={nameRef}
            label={t('fx.new_group.name.label')}
            value={name}
            onChangeText={setName}
            placeholder={t('fx.new_group.name.ph')}
            accessibilityLabel={t('fx.new_group.name.label')}
            autoFocus
            autoCapitalize="words"
            returnKeyType="done"
            onSubmitEditing={onSubmit}
            maxLength={100}
          />
        </View>
        <Section footer={`${t('fx.new_group.cur.hint')} ${t('fx.new_group.cur.other')}`}>
          <ListRow
            title={t('fx.new_group.cur.label')}
            detail={currencyName ? `${groupCurrency} · ${currencyName}` : groupCurrency}
            accessory="chevron"
            onPress={() => setPickerOpen(true)}
          />
        </Section>
        <View style={[styles.footer, { marginBottom: keyboardInset }]}>
          {reason ? (
            <Text variant="footnote" color="secondaryLabel" align="center">
              {reason}
            </Text>
          ) : null}
          <Button
            title={t('fx.new_group.create')}
            size="large"
            disabled={offline}
            loading={createGroup.isLoading}
            onPress={onSubmit}
          />
          <Button title={t('common.cancel')} variant="plain" onPress={() => router.back()} />
        </View>
        {currencySheet}
      </Sheet>
    );
  }

  return (
    <Screen keyboard scroll edges={[]} background="grouped" padded={false}>
      <ModalHeader
        title={t('fx.new_group.title')}
        onCancel={() => router.back()}
        confirm={{
          label: t('groups.create'),
          disabled: offline,
          loading: createGroup.isLoading,
          onPress: onSubmit,
        }}
      />

      <Section
        style={styles.section}
        footer={[reason, `${t('fx.new_group.cur.hint')}\n\n${t('fx.new_group.cur.other')}`]
          .filter(Boolean)
          .join('\n\n')}
      >
        <Input
          ref={nameRef}
          inline
          value={name}
          onChangeText={setName}
          placeholder={t('fx.new_group.name.ph')}
          accessibilityLabel={t('fx.new_group.name.label')}
          autoFocus
          autoCapitalize="words"
          returnKeyType="done"
          onSubmitEditing={onSubmit}
          maxLength={100}
        />
        <ListRow
          title={t('fx.new_group.cur.label')}
          detail={currencyName ? `${groupCurrency} · ${currencyName}` : groupCurrency}
          accessory="chevron"
          onPress={() => setPickerOpen(true)}
        />
      </Section>

      {currencySheet}
    </Screen>
  );
};

const styles = StyleSheet.create({
  sheet: { gap: spacing[4], paddingHorizontal: spacing[4], paddingTop: spacing[2] },
  footer: {
    gap: spacing[1],
    paddingHorizontal: spacing[4],
    paddingTop: spacing[2],
    paddingBottom: spacing[4],
  },
  section: { marginTop: spacing[4] },
});

export default NewGroup;
