import { router } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { Avatar, Card, ListRow, MoneyWithWord, Text } from '@/components/ui';
import { shortDate } from '@/lib/dates';
import { colors, radii, spacing } from '@/theme/tokens';
import { type CurrencyBalance } from '~/utils/balanceSummary';

type Member = { user: { id: number; name: string | null; email: string | null } };

export interface GroupCardProps {
  group: { id: number; name: string; groupUsers: Member[] };
  lastDate: Date | null;
  /** Your balances in the group; empty when you're square. */
  balances: CurrencyBalance[];
  archived?: boolean;
}

/**
 * A group on the Groups tab, as the website's card: name, "4 people · last expense 11 Dec", up to
 * four members, and your balance (or "You're square"). Archived cards have no footer. On iPhone
 * it's a row of the section's card (E1).
 */
export const GroupCard: React.FC<GroupCardProps> = ({ group, lastDate, balances, archived }) => {
  const { t, i18n } = useTranslation();
  const meta = `${t('web.groups.people', { count: group.groupUsers.length })}${
    lastDate
      ? ` · ${t('web.groups.last_expense', { date: shortDate(lastDate, i18n.language) })}`
      : ''
  }`;

  const open = () =>
    router.push({ pathname: '/groups/[groupId]', params: { groupId: String(group.id) } });

  if ('ios' === Platform.OS) {
    return (
      <ListRow
        accessory="chevron"
        onPress={open}
        title={group.name}
        subtitle={
          <>
            <Text variant="footnote" color="secondaryLabel">
              {meta}
            </Text>
            <View
              style={[styles.avatars, styles.rowAvatars]}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              {group.groupUsers.slice(0, 4).map(({ user }, index) => (
                <View key={user.id} style={[styles.avatar, 0 < index ? styles.overlap : null]}>
                  <Avatar name={user.name} email={user.email} size={28} />
                </View>
              ))}
            </View>
          </>
        }
        right={
          archived ? undefined : balances.length ? (
            <View style={styles.rowAmounts}>
              {balances.map((balance, index) => (
                <MoneyWithWord
                  key={balance.currency}
                  cents={balance.cents}
                  currency={balance.currency}
                  kind="you-total"
                  layout={0 === index ? 'stacked' : 'inline'}
                  variant={0 === index ? 'headline' : 'footnote'}
                />
              ))}
            </View>
          ) : (
            <Text variant="footnote" color="secondaryLabel">
              {t('web.groups.you_square')}
            </Text>
          )
        }
      />
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      onPress={open}
      style={({ pressed }) => [styles.press, pressed ? styles.pressed : null]}
    >
      <Card style={archived ? styles.archived : undefined}>
        <View style={styles.top}>
          <View style={styles.title}>
            <Text variant="title3" weight="semibold" numberOfLines={1}>
              {group.name}
            </Text>
            <Text variant="footnote" color="secondaryLabel">
              {meta}
            </Text>
          </View>
          <View
            style={styles.avatars}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            {group.groupUsers.slice(0, 4).map(({ user }, index) => (
              <View key={user.id} style={[styles.avatar, 0 < index ? styles.overlap : null]}>
                <Avatar name={user.name} email={user.email} size={28} />
              </View>
            ))}
          </View>
        </View>
        {archived ? null : (
          <View style={styles.foot}>
            {balances.length ? (
              balances.map((balance) => (
                <MoneyWithWord
                  key={balance.currency}
                  cents={balance.cents}
                  currency={balance.currency}
                  kind="you-total"
                  layout="inline"
                  variant="headline"
                />
              ))
            ) : (
              <View style={styles.chip}>
                <Text variant="footnote" weight="bold">
                  {t('web.groups.you_square')}
                </Text>
              </View>
            )}
          </View>
        )}
      </Card>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  press: { marginHorizontal: spacing[4], marginBottom: spacing[3] },
  pressed: { opacity: 0.7 },
  archived: { opacity: 0.7 },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing[3] },
  title: { flex: 1, gap: 2 },
  avatars: { flexDirection: 'row' },
  rowAvatars: { marginTop: spacing[1], marginLeft: -2 },
  rowAmounts: { alignItems: 'flex-end', gap: 2 },
  avatar: {
    borderRadius: radii.full,
    borderWidth: 2,
    borderColor: colors.secondaryGroupedBackground,
  },
  overlap: { marginLeft: -6 },
  foot: {
    marginTop: spacing[3],
    paddingTop: spacing[3],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.separator,
    alignItems: 'flex-start',
    gap: 2,
  },
  chip: {
    height: 28,
    justifyContent: 'center',
    paddingHorizontal: spacing[3],
    borderRadius: radii.full,
    backgroundColor: colors.fill,
  },
});
