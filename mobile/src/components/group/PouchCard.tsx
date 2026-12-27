import React from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View, useColorScheme } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { Avatar, Button, MoneyWithWord, Text } from '@/components/ui';
import {
  stampSaldato,
  stampSaldatoOnDark,
  stampSettled,
  stampSettledOnDark,
} from '@/components/ui/brandSvgs';
import { androidRadii } from '@/theme/shapes';
import { colors, radii, spacing } from '@/theme/tokens';

import { type pouchView } from './pouchView';

const isIOS = 'ios' === Platform.OS;

type Member = { id: number; name: string | null; email: string | null; image?: string | null };

/**
 * The group's Marsupio card, as the website's PouchCard (B1 shot group-active): your
 * part large, every other member's balance, money from before in other currencies, and "Svuota il
 * marsupio". When everyone is square: the SALDATO / SETTLED stamp and "Tana libera tutti!".
 */
export const PouchCard: React.FC<{
  view: ReturnType<typeof pouchView>;
  members: Member[];
  fromBefore?: React.ReactNode;
  onSettle?: () => void;
}> = ({ view, members, fromBefore, onSettle }) => {
  const { t, i18n } = useTranslation();
  const dark = 'dark' === useColorScheme();
  const nameOf = (id: number) => {
    const member = members.find((m) => m.id === id);
    return member?.name ?? member?.email ?? t('groups.left_member');
  };
  const italian = i18n.language.startsWith('it');
  const stamp = italian
    ? dark
      ? stampSaldatoOnDark
      : stampSaldato
    : dark
      ? stampSettledOnDark
      : stampSettled;

  if (view.square) {
    return (
      <View style={[styles.card, styles.center]}>
        <View accessible accessibilityRole="image" accessibilityLabel={t('web.group.stamp_alt')}>
          <SvgXml xml={stamp} width={230} height={120} />
        </View>
        <Text variant="title2" weight="bold" align="center">
          {t('web.group.settled_title')}
        </Text>
        <Text color="secondaryLabel" align="center">
          {t('web.group.settled_body')}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      {isIOS ? (
        <Text variant="subheadline" color="secondaryLabel">
          {`${t('web.group.pouch_title')} · ${t('web.group.pouch_yours')}`}
        </Text>
      ) : (
        <>
          <Text variant="title2" weight="bold">
            {t('web.group.pouch_title')}
          </Text>
          <Text variant="footnote" color="secondaryLabel">
            {t('web.group.pouch_sub')}
          </Text>
          <Text variant="subheadline" color="secondaryLabel" style={styles.yoursLabel}>
            {t('web.group.pouch_yours')}
          </Text>
        </>
      )}
      {view.yours.length ? (
        view.yours.map((balance) => (
          <MoneyWithWord
            key={balance.currency}
            cents={balance.cents}
            currency={balance.currency}
            kind="you-total"
            layout="inline"
            variant="largeTitle"
          />
        ))
      ) : (
        <Text variant="largeTitle" weight="bold" color="secondaryLabel">
          {t('web.money.settled')}
        </Text>
      )}
      <View style={isIOS ? styles.iosMembers : styles.members}>
        {view.others.map((row) => (
          <View key={row.userId} style={[styles.member, isIOS ? styles.iosMember : null]}>
            <Avatar
              name={nameOf(row.userId)}
              email={members.find((m) => m.id === row.userId)?.email}
              size={32}
            />
            <Text style={styles.flex} numberOfLines={1}>
              {nameOf(row.userId)}
            </Text>
            <View style={styles.amounts}>
              {row.balances.length ? (
                row.balances.map((balance) => (
                  <MoneyWithWord
                    key={balance.currency}
                    cents={balance.cents}
                    currency={balance.currency}
                    kind="other"
                    layout="inline"
                  />
                ))
              ) : (
                <Text variant="footnote" color="secondaryLabel">
                  {t('web.money.settled')}
                </Text>
              )}
            </View>
          </View>
        ))}
      </View>
      {fromBefore}
      {onSettle ? (
        <Button
          title={t('web.group.settle')}
          variant="gray"
          size="large"
          onPress={onSettle}
          style={styles.settle}
        />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    marginHorizontal: spacing[4],
    padding: spacing[5],
    gap: spacing[1],
    borderRadius: isIOS ? radii.section : androidRadii.card,
    borderCurve: 'continuous',
    backgroundColor: colors.secondaryGroupedBackground,
  },
  center: { alignItems: 'center', gap: spacing[2] },
  yoursLabel: { marginTop: spacing[3] },
  members: {
    marginTop: spacing[3],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.separator,
  },
  member: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    minHeight: 52,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.separator,
  },
  iosMembers: { marginTop: spacing[2] },
  iosMember: { minHeight: 44, borderBottomWidth: 0 },
  flex: { flex: 1 },
  amounts: { alignItems: 'flex-end' },
  settle: { marginTop: spacing[4] },
});
