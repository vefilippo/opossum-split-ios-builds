/**
 * The group screen's ⋮ menu on Android (B1 call 15): details, add people, share the invite link,
 * export, statistics, then — after a divider — archive / unarchive and leave, with their hints.
 */
export type GroupMenuKey =
  | 'details'
  | 'add_people'
  | 'share'
  | 'export'
  | 'stats'
  | 'archive'
  | 'unarchive'
  | 'leave';

export type GroupMenuItem = {
  key: GroupMenuKey;
  hintKey?: 'web.group.leave_hint' | 'web.group.archive_hint';
  divider?: true;
};

const HINTS: Partial<Record<GroupMenuKey, GroupMenuItem['hintKey']>> = {
  leave: 'web.group.leave_hint',
  archive: 'web.group.archive_hint',
};

export const groupMenu = (input: {
  archived: boolean;
  exitKeys: readonly ('archive' | 'unarchive' | 'leave')[];
}): GroupMenuItem[] => [
  { key: 'details' },
  // An archived group is read-only
  ...(input.archived ? [] : [{ key: 'add_people' as const }, { key: 'share' as const }]),
  { key: 'export' },
  { key: 'stats' },
  ...input.exitKeys.map((key, index) => ({
    key,
    ...(HINTS[key] ? { hintKey: HINTS[key] } : {}),
    ...(0 === index ? { divider: true as const } : {}),
  })),
];
