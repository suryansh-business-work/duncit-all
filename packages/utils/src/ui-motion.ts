/**
 * The framework-free half of the shared motion: rolling digits and swipe to
 * delete. mWeb (CSS) and the app (Animated) draw them from the same numbers.
 */

/** One character of a rolling number. `from` and `to` are null for a non-digit. */
export interface RollingColumn {
  /** Counted from the right, so a digit keeps its column when the number grows. */
  key: string;
  char: string;
  from: number | null;
  to: number | null;
}

const digitOf = (char: string | undefined): number | null =>
  char !== undefined && char >= '0' && char <= '9' ? Number(char) : null;

/** The columns that roll `previous` into `next`; a digit with no past rolls up from 0. */
export function rollingColumns(previous: string, next: string): RollingColumn[] {
  const before = [...previous].reverse();
  return [...next]
    .reverse()
    .map((char, place) => {
      const to = digitOf(char);
      return {
        key: String(place),
        char,
        from: to === null ? null : (digitOf(before[place]) ?? 0),
        to,
      };
    })
    .reverse();
}

/** How wide the Delete action a swipe uncovers is. */
export const ROW_SWIPE_ACTION_WIDTH = 88;

/** Where the row sits under the finger: never right of home, never past the action. */
export function rowSwipeOffset(start: number, dx: number): number {
  return Math.max(-ROW_SWIPE_ACTION_WIDTH, Math.min(0, start + dx));
}

/** Where a released row comes to rest: open past halfway, closed before it. */
export function rowSwipeSettle(offset: number): number {
  return offset <= -ROW_SWIPE_ACTION_WIDTH / 2 ? -ROW_SWIPE_ACTION_WIDTH : 0;
}
