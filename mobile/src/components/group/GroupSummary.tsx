import React from 'react';
import { useTranslation } from 'react-i18next';

import { getPersonName } from '@/components/expense';
import { Avatar, ListRow, Section, Text, rowInset } from '@/components/ui';
import { formatMoney } from '@/lib/money';

type Member = { id: number; name: string | null; email: string | null; image: string | null };
type Balance = { userId: number; firendId: number; currency: string; amount: number };

const MEMBER_AVATAR = 32;

/** The current user's non-zero balances in the group, largest first. */
const getMyBalances = (groupBalances: Balance[], userId: number) =>
  groupBalances
    .filter((balance) => balance.userId === userId && 0 !== balance.amount)
    .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));

/** Who owes you and whom you owe in the group, one row per member and currency. */
export const GroupBalances: React.FC<{
  userId: number;
  groupBalances: Balance[];
  members: Member[];
  /** Balances left in other currencies from before the group had one (0.8): titled apart. */
  fromBefore?: { title: string; body: string };
}> = ({ userId, groupBalances, members, fromBefore }) => {
  const { t } = useTranslation();
  const membersById = new Map(members.map((member) => [member.id, member]));
  const myBalances = getMyBalances(groupBalances, userId);

  if (!myBalances.length) {
    return null;
  }

  return (
    <Section
      header={fromBefore?.title ?? t('groups.balances')}
      footer={fromBefore?.body}
      separatorInset={rowInset(MEMBER_AVATAR)}
    >
      {myBalances.map((balance) => {
        const member = membersById.get(balance.firendId);
        const name = member ? getPersonName(member) : t('groups.left_member');
        const isOwed = 0 < balance.amount;

        return (
          <ListRow
            key={`${balance.firendId}-${balance.currency}`}
            left={
              <Avatar
                name={member?.name}
                email={member?.email}
                image={member?.image}
                size={MEMBER_AVATAR}
              />
            }
            title={
              isOwed ? t('groups.member_owes_you', { name }) : t('groups.you_owe_member', { name })
            }
            right={
              <Text color={isOwed ? 'positive' : 'negative'} tabular numberOfLines={1}>
                {formatMoney(balance.amount, balance.currency)}
              </Text>
            }
          />
        );
      })}
    </Section>
  );
};
