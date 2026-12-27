import { Link, router } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { Avatar, ListRow, MoneyWithWord } from '@/components/ui';
import { layout } from '@/theme/tokens';
import { type CurrencyBalance } from '~/utils/balanceSummary';

type Friend = { id: number; name: string | null; email: string | null; image?: string | null };

/** A friend under "Person by person": every currency you share, main currency first. */
export const PersonBalanceRow: React.FC<{ friend: Friend; balances: CurrencyBalance[] }> = ({
  friend,
  balances,
}) => {
  const { t } = useTranslation();
  const params = { friendId: String(friend.id) };
  const name = friend.name ?? friend.email ?? '';
  const firstName = name.split(' ')[0] ?? name;
  const row = (
    <ListRow
      accessory="chevron"
      title={name}
      left={
        <Avatar
          name={friend.name}
          email={friend.email}
          image={friend.image}
          size={layout.rowAvatar}
        />
      }
      right={
        <View style={styles.amounts}>
          {balances.map((balance, index) => (
            <MoneyWithWord
              key={balance.currency}
              cents={balance.cents}
              currency={balance.currency}
              kind="you"
              name={firstName}
              layout={0 === index ? 'stacked' : 'inline'}
              variant={0 === index ? 'headline' : 'footnote'}
            />
          ))}
        </View>
      }
      onPress={() => router.push({ pathname: '/balances/[friendId]', params })}
    />
  );
  if ('ios' !== Platform.OS) {
    return row;
  }
  // Press and hold: shortcuts to what the person's page offers too (E1 call 9)
  return (
    <Link href={{ pathname: '/balances/[friendId]', params }} asChild>
      <Link.Trigger>{row}</Link.Trigger>
      <Link.Menu>
        <Link.MenuAction
          icon="person.crop.circle"
          onPress={() => router.push({ pathname: '/balances/[friendId]', params })}
        >
          {t('balances.view_balance')}
        </Link.MenuAction>
        <Link.MenuAction icon="plus" onPress={() => router.push({ pathname: '/add', params })}>
          {t('balances.friend.add_expense')}
        </Link.MenuAction>
        <Link.MenuAction
          icon="arrow.left.arrow.right"
          onPress={() => router.push({ pathname: '/settle-up', params })}
        >
          {t('balances.friend.settle_up')}
        </Link.MenuAction>
      </Link.Menu>
    </Link>
  );
};

const styles = StyleSheet.create({
  amounts: { alignItems: 'flex-end', gap: 2 },
});
