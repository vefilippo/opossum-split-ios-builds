/**
 * Group members who can still be added to a group expense being edited: in the group now, not on
 * the expense, and not a deleted account. Kept in group order.
 */
export const getAddableGroupMembers = <T extends { id: number; deletedAt: Date | null }>(
  members: readonly T[],
  participants: readonly { id: number }[],
): T[] => {
  const onExpense = new Set(participants.map((p) => p.id));
  return members.filter((member) => !member.deletedAt && !onExpense.has(member.id));
};
