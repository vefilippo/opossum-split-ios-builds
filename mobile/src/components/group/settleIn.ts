/**
 * A group's "Settle in" currency (0.8 decision 4): anyone in the group can change it, only while
 * everyone is settled up, in every currency (group.updateCurrency refuses otherwise).
 */
import { isGroupSettled } from '~/utils/fxView';

export const settleInState = (groupBalances: readonly { amount: number }[]) =>
  isGroupSettled(groupBalances) ? ('changeable' as const) : ('locked' as const);

/** The words for a refusal the server sent because someone owes, else null. */
export const settleInError = (message: string) =>
  'group_not_settled' === message ? ('fx.group.det.locked' as const) : null;

/**
 * The line under "Settle in": why it's locked, or that it can be changed while everyone is
 * settled up. Nothing for an archived group, which can't be changed at all.
 */
export const settleInFooter = (state: 'locked' | 'changeable', archived: boolean) =>
  archived
    ? null
    : 'locked' === state
      ? ('fx.group.det.locked' as const)
      : ('fx.group.det.cur.hint' as const);

/**
 * Android's "Si salda in" row (B1 call 16): the lock only when it's locked, tappable only when it
 * can change, and the same footer as iOS.
 */
export const settleInRow = (state: 'locked' | 'changeable', archived: boolean) => ({
  locked: 'locked' === state,
  pressable: 'changeable' === state && !archived,
  footer: settleInFooter(state, archived),
});
