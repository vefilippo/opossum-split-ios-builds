/**
 * The add button's shape while a list scrolls (B1 call 1): extended ("+ Add expense") at the top
 * and while scrolling up, the round "+" while scrolling down. Moves under 8 dp are ignored.
 */
const JITTER = 8;

export const fabExtended = (
  prev: { y: number; extended: boolean },
  y: number,
): { y: number; extended: boolean } => {
  if (0 >= y) {
    return { y, extended: true };
  }
  if (Math.abs(y - prev.y) < JITTER) {
    return prev;
  }
  return { y, extended: y < prev.y };
};
