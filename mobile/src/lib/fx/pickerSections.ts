/**
 * The currency picker's sections (B1 call 10, 0.8 call 20): the group's or your main currency,
 * Recent, All. Each currency once; a search filters every section by code or name.
 */
import { ECB_CURRENCIES } from '~/utils/fx';

export type PickerSection = {
  key: 'pinned' | 'recent' | 'all';
  title: 'fx.picker.group' | 'fx.picker.main' | 'fx.picker.recent' | 'fx.picker.all';
  codes: string[];
};

export const pickerSections = ({
  pinned,
  recent,
  all,
  query,
  nameOf,
}: {
  pinned?: { code: string; kind: 'group' | 'main' };
  recent: string[];
  all: string[];
  query: string;
  nameOf: (code: string) => string;
}): PickerSection[] => {
  const search = query.trim().toLowerCase();
  const matches = (code: string) =>
    '' === search ||
    code.toLowerCase().includes(search) ||
    nameOf(code).toLowerCase().includes(search);
  const pinnedCodes = pinned && all.includes(pinned.code) ? [pinned.code] : [];
  const recentCodes = recent.filter(
    (code, index) =>
      all.includes(code) && !pinnedCodes.includes(code) && recent.indexOf(code) === index,
  );
  const rest = all.filter((code) => !pinnedCodes.includes(code) && !recentCodes.includes(code));
  const sections: PickerSection[] = [
    {
      key: 'pinned',
      title: 'group' === pinned?.kind ? 'fx.picker.group' : 'fx.picker.main',
      codes: pinnedCodes.filter(matches),
    },
    { key: 'recent', title: 'fx.picker.recent', codes: recentCodes.filter(matches) },
    { key: 'all', title: 'fx.picker.all', codes: rest.filter(matches) },
  ];
  return sections.filter((section) => section.codes.length);
};

/** The ECB publishes no rate for it: the rate is typed by hand ("rate by hand" in the picker). */
export const byHand = (code: string) => 'EUR' !== code && !ECB_CURRENCIES.includes(code);
