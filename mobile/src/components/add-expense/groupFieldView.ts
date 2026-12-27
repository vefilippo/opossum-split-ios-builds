/**
 * The Android add-expense "Group" field (B1 call 9, 0.4 call 10): the group's name or, outside
 * groups, the people the expense is with. Tapping it opens the picker in a sheet.
 */

type Person = { id: number; name: string | null; email: string | null };

export type GroupFieldState =
  | { kind: 'empty' }
  | { kind: 'group'; name: string; locked: boolean }
  | { kind: 'people'; names: string[]; locked: boolean };

export const groupField = (state: {
  group: { name: string } | null | undefined;
  participants: Person[];
  currentUserId: number;
  isEditing: boolean;
}): GroupFieldState => {
  if (state.group) {
    // Like today and the website, only a group is locked while editing
    return { kind: 'group', name: state.group.name, locked: state.isEditing };
  }
  const names = state.participants
    .filter((person) => person.id !== state.currentUserId)
    .map((person) => person.name ?? person.email ?? '');
  return names.length ? { kind: 'people', names, locked: false } : { kind: 'empty' };
};

type Translate = (key: string, values?: Record<string, unknown>) => string;

/** "Weekend a Londra", "Luca", "Luca, Marta", "Luca + 2", or the empty hint. */
export const groupFieldLabel = (field: GroupFieldState, t: Translate): string => {
  switch (field.kind) {
    case 'empty':
      return t('droid.group_field_empty');
    case 'group':
      return field.name;
    case 'people': {
      const [first = '', second = ''] = field.names;
      if (1 === field.names.length) {
        return first;
      }
      return 2 === field.names.length
        ? t('droid.names_pair', { a: first, b: second })
        : t('droid.names_more', { a: first, rest: field.names.length - 1 });
    }
  }
};

/** Picking a group is the whole answer; picking people may go on. */
export const pickerClosesOn = (kind: 'group' | 'person') => 'group' === kind;
