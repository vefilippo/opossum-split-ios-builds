/**
 * Android shapes from the approved B1 mockups (call 6): Material sizes with Opossum corners.
 * Pure, so it can be tested.
 */
export const androidRadii = {
  card: 20,
  chip: 8,
  /** Outlined text fields. */
  field: 12,
  /** Bottom sheets and dialogs. */
  sheet: 28,
  menu: 12,
  /** The add button keeps Material's 16 dp (call 3). */
  fab: 16,
  pill: 999,
} as const;

/** Material's minimum touch target. */
export const MIN_TOUCH = 48;
