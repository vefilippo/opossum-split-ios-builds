import { router } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { Button, Card, MoneyWithWord, Text } from '@/components/ui';
import { colors, radii, spacing } from '@/theme/tokens';

import { type balancesView } from './balancesView';

type View_ = ReturnType<typeof balancesView>;

/**
 * The top of the Balances tab, as the website's summary card: "In total, in EUR" and the net,
 * what you're owed and owe with how many people, other currencies apart, and "Settle up".
 */
export const BalanceSummaryCard: React.FC<{ view: View_ }> = ({ view }) => {
  const { t } = useTranslation();
  const { summary, mainCurrency, oweMostId } = view;

  return (
    <Card style={styles.card}>
      <Text variant="subheadline" color="secondaryLabel">
        {t('web.balances.total', { currency: mainCurrency })}
      </Text>
      <MoneyWithWord
        cents={summary.net}
        currency={mainCurrency}
        kind="you-total"
        // iPhone: the word on the amount's line (E1)
        layout={'ios' === Platform.OS ? 'inline' : 'stacked'}
        align="left"
        variant="largeTitle"
      />
      {summary.owed || summary.owe ? (
        <View style={styles.pair}>
          <View style={styles.half}>
            {summary.owed ? (
              <>
                <MoneyWithWord
                  cents={summary.owed}
                  currency={mainCurrency}
                  kind="you-total"
                  align="left"
                />
                <Text variant="caption1" color="secondaryLabel">
                  {t('web.balances.from_people', { count: summary.owedPeople })}
                </Text>
              </>
            ) : null}
          </View>
          <View style={styles.half}>
            {summary.owe ? (
              <>
                <MoneyWithWord
                  cents={-summary.owe}
                  currency={mainCurrency}
                  kind="you-total"
                  align="left"
                />
                <Text variant="caption1" color="secondaryLabel">
                  {t('web.balances.to_people', { count: summary.owePeople })}
                </Text>
              </>
            ) : null}
          </View>
        </View>
      ) : null}
      {summary.other.length ? (
        <View style={styles.other}>
          <Text variant="subheadline" weight="bold">
            {t('web.balances.other_currencies')}
          </Text>
          {summary.other.map((balance) => (
            <MoneyWithWord
              key={balance.currency}
              cents={balance.cents}
              currency={balance.currency}
              kind="you-total"
              layout="inline"
              variant="subheadline"
            />
          ))}
          <Text variant="caption1" color="secondaryLabel">
            {t('web.balances.other_note')}
          </Text>
        </View>
      ) : null}
      {null !== oweMostId ? (
        <Button
          title={t('web.balances.settle')}
          variant="gray"
          style={styles.settle}
          onPress={() =>
            // The settle-up sheet with the person you owe the most (web rule, B1 call 13)
            router.push({ pathname: '/settle-up', params: { friendId: String(oweMostId) } })
          }
        />
      ) : null}
    </Card>
  );
};

const styles = StyleSheet.create({
  card: {
    marginHorizontal: spacing[4],
    marginBottom: spacing[4],
    gap: spacing[2],
  },
  pair: {
    flexDirection: 'row',
    // With large text the amounts don't fit side by side: one goes under the other
    flexWrap: 'wrap',
    gap: spacing[4],
    marginTop: spacing[2],
    paddingTop: spacing[3],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.separator,
  },
  half: {
    flexGrow: 1,
    minWidth: '45%',
    gap: 2,
  },
  other: {
    marginTop: spacing[2],
    padding: spacing[3],
    gap: 2,
    borderRadius: radii.md,
    backgroundColor: colors.fill,
  },
  settle: {
    marginTop: spacing[2],
  },
});
