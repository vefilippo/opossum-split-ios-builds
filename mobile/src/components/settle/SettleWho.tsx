import { router } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { useCurrentUser } from '@/components/expense';
import { NotOnPhone, UpdatedLine } from '@/components/offline';
import {
  Avatar,
  EmptyState,
  ListRow,
  MoneyWithWord,
  Section,
  Spinner,
  icons,
} from '@/components/ui';
import { api } from '@/lib/api';
import { useNotOnPhone } from '@/lib/offline/useNotOnPhone';

import { balancesView } from '../balances/balancesView';
import { useSettleUpdatedLabel } from './SettleNotes';
import { SettleHeader } from './shared';
import { settleTargets } from './settleTargets';

/**
 * Settle up opened without a person (the "Salda" shortcut with several people you owe, B1 call
 * 25): "Who are you settling with?", biggest debt first; tapping one moves on to them.
 */
export const SettleWho: React.FC = () => {
  const { t } = useTranslation();
  const user = useCurrentUser();
  const query = api.user.getBalances.useQuery();
  const notOnPhone = useNotOnPhone(query);
  const updated = useSettleUpdatedLabel(query);

  if (notOnPhone) {
    return (
      <>
        <SettleHeader title={t('droid.settle_who')} />
        <NotOnPhone />
      </>
    );
  }

  if (!query.data) {
    return query.isError ? (
      <EmptyState icon={icons.error} title={t('common.something_went_wrong')} />
    ) : (
      <Spinner />
    );
  }

  const main = balancesView(query.data.rows, user?.currency ?? 'EUR').mainCurrency;
  const targets = settleTargets(query.data.rows, main);

  return (
    <>
      <SettleHeader title={t('droid.settle_who')} />
      <UpdatedLine label={updated} />
      {targets.length ? (
        <Section>
          {targets.map(({ friendId, cents, friend }) => (
            <ListRow
              key={friendId}
              left={
                <Avatar name={friend.name} email={friend.email} image={friend.image} size={40} />
              }
              title={friend.name ?? friend.email ?? ''}
              right={
                <MoneyWithWord
                  cents={-cents}
                  currency={main}
                  kind="you"
                  name={friend.name ?? friend.email ?? ''}
                />
              }
              onPress={() => router.setParams({ friendId: String(friendId) })}
            />
          ))}
        </Section>
      ) : (
        <EmptyState icon={icons.settle} title={t('droid.settle_nobody')} />
      )}
    </>
  );
};
