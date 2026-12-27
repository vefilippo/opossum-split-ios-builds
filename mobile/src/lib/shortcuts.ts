/**
 * The app icon's long-press shortcuts (call 25, answer C). Pure, so it can be tested; the
 * `useShortcuts` hook sets them on the phone.
 */
export interface ShortcutEntry {
  addedBy: number;
  groupId: number | null;
  createdAt: string;
  group: { name: string; archivedAt: string | null; isMember: boolean } | null;
}

export interface ShortcutGroup {
  id: number;
  name: string;
}

/** The group of the latest expense you added in a group you're still in and isn't archived. */
export const pickShortcutGroup = (
  entries: ShortcutEntry[],
  userId: number,
): ShortcutGroup | null => {
  const latest = entries
    .filter(
      (entry) =>
        entry.addedBy === userId &&
        null !== entry.groupId &&
        entry.group &&
        !entry.group.archivedAt &&
        entry.group.isMember,
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  return latest?.groupId && latest.group ? { id: latest.groupId, name: latest.group.name } : null;
};

export interface ShortcutLabels {
  add: string;
  /** With `{{name}}` for the group's name. */
  addTo: string;
  settle: string;
}

export interface ShortcutItem {
  id: string;
  title: string;
  /** Android drawable from app.config.ts (expo-quick-actions androidIcons): plum circle, cream glyph. */
  icon: 'shortcut_add' | 'shortcut_group' | 'shortcut_settle';
  params: { href: string };
}

/** Add expense, Add to <group> (when there is one), Settle up (opens Balances). */
export const shortcutItems = (
  group: ShortcutGroup | null,
  labels: ShortcutLabels,
): ShortcutItem[] => [
  { id: 'add', title: labels.add, icon: 'shortcut_add', params: { href: '/add' } },
  ...(group
    ? [
        {
          id: 'add-group',
          title: labels.addTo.replace('{{name}}', group.name),
          icon: 'shortcut_group' as const,
          params: { href: `/add?groupId=${group.id}` },
        },
      ]
    : []),
  // Balances then opens settle-up for whoever you owe (settleRouteFor)
  {
    id: 'settle',
    title: labels.settle,
    icon: 'shortcut_settle',
    params: { href: '/balances?settle=1' },
  },
];

/** The remembered group as stored, tied to the account that used it. */
export const serializeGroup = (group: ShortcutGroup, userId: number) =>
  JSON.stringify({ userId, id: group.id, name: group.name });

/** The remembered group, only for the account that stored it; anything else is ignored. */
export const parseStoredGroup = (
  raw: string | null,
  userId: number | null,
): ShortcutGroup | null => {
  if (!raw || null === userId) {
    return null;
  }
  try {
    const value = JSON.parse(raw) as { userId?: unknown; id?: unknown; name?: unknown };
    return value.userId === userId && 'number' === typeof value.id && 'string' === typeof value.name
      ? { id: value.id, name: value.name }
      : null;
  } catch {
    return null;
  }
};

/**
 * Opens what a shortcut asks for, once per action: the launch action stays set for the whole
 * process and the hook calls back on every render, so the same action must not push again.
 */
export const makeShortcutOpener = (push: (href: string) => void) => {
  let last: object | undefined;
  return (
    action: { id?: string; title?: string; params?: Record<string, unknown> | null } | undefined,
  ) => {
    if (!action || action === last) {
      return;
    }
    last = action;
    const href = action.params?.href;
    if ('string' === typeof href) {
      push(href);
    }
  };
};

/**
 * The remembered group, only while it's in your groups list (not archived, not left), with its
 * current name.
 */
export const validateShortcutGroup = (
  stored: ShortcutGroup | null,
  groups: { group: { id: number; name: string; archivedAt: string | Date | null } }[],
): ShortcutGroup | null => {
  if (!stored) {
    return null;
  }
  const match = groups.find(({ group }) => group.id === stored.id && !group.archivedAt);
  return match ? { id: match.group.id, name: match.group.name } : null;
};
