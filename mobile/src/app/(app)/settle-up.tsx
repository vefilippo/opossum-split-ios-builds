import { Stack, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { Platform, ScrollView, StyleSheet, useWindowDimensions } from 'react-native';

import { EditPayment, FriendSettleUp, GroupSettleUp } from '@/components/settle';
import { SettleFooter } from '@/components/settle/shared';
import { SettleWho } from '@/components/settle/SettleWho';
import { Sheet } from '@/components/ui';
import { goBackOr } from '@/lib/navigation';
import { useKeyboardInset } from '@/lib/useKeyboardInset';
import { colors, spacing } from '@/theme/tokens';

/** Record and Cancel, with their padding (SettleFooter). */
const FOOTER_HEIGHT = 140;

const toId = (value: string | undefined) => {
  const id = Number(value);
  return Number.isInteger(id) && 0 < id ? id : undefined;
};

/**
 * Settle-up form sheet. `?friendId=` settles with a friend across all balances or one shared group;
 * `?groupId=` (optionally with `friendId`) settles inside that group only. Each step sets the
 * sheet's title and its Save button. `?waitingKey=` changes a payment still waiting
 * to be sent.
 */
const SettleUp = () => {
  const params = useLocalSearchParams<{
    friendId?: string;
    groupId?: string;
    waitingKey?: string;
  }>();
  const friendId = toId(params.friendId);
  const groupId = toId(params.groupId);
  const keyboardInset = useKeyboardInset();
  const { height } = useWindowDimensions();

  const content = (() => {
    if (params.waitingKey) {
      return <EditPayment waitingKey={params.waitingKey} />;
    }

    if (groupId) {
      return <GroupSettleUp groupId={groupId} friendId={friendId} />;
    }

    if (friendId) {
      return <FriendSettleUp friendId={friendId} />;
    }

    // Opened without a person (e.g. from Balances' "Settle up"), ask who first
    return <SettleWho />;
  })();

  if ('android' === Platform.OS) {
    return (
      <Sheet visible onClose={() => goBackOr()} padded={false}>
        <ScrollView
          // Room for the footer (Record, Cancel) and, while typing, the keyboard
          style={[styles.fitSheet, { maxHeight: height * 0.85 - FOOTER_HEIGHT - keyboardInset }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
        >
          {content}
        </ScrollView>
        <SettleFooter keyboardInset={keyboardInset} />
      </Sheet>
    );
  }

  return (
    <>
      <ScrollView
        style={styles.sheet}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
      >
        {content}
        <SettleFooter />
      </ScrollView>
      {/* The layout hides the header; each step shows its title and buttons in it instead */}
      <Stack.Screen
        options={{
          headerShown: true,
          contentStyle: { backgroundColor: colors.groupedBackground },
        }}
      />
    </>
  );
};

const styles = StyleSheet.create({
  // Android's sheet fits its content, up to the screen
  fitSheet: {
    flexGrow: 0,
  },
  sheet: {
    flex: 1,
    backgroundColor: colors.groupedBackground,
  },
  content: {
    flexGrow: 1,
    paddingBottom: spacing[8],
  },
});

export default SettleUp;
