/**
 * When the bar at the foot of the app is out of the way: it leaves as the reader
 * moves down a page, so the page gets the whole screen, and comes back on the
 * first move up. Framework-free: mWeb feeds it `scrollTop`, the app
 * `contentOffset.y`, and each draws its own bar.
 */
export interface BarScrollState {
  hidden: boolean;
  /** The furthest point reached in the current direction; the next turn is measured from it. */
  mark: number;
}

export const BAR_SHOWN: BarScrollState = { hidden: false, mark: 0 };

/** This close to the top the bar is always there. */
const TOP_PX = 24;
/** A move shorter than this is a resting thumb, not a direction. */
const TURN_PX = 12;

/** `max` is the furthest the page scrolls: a bounce past either end is not a move. */
export function barAfterScroll(state: BarScrollState, y: number, max: number): BarScrollState {
  const at = Math.min(Math.max(y, 0), Math.max(max, 0));
  if (at <= TOP_PX) return { hidden: false, mark: at };
  const travelled = state.hidden ? state.mark - at : at - state.mark;
  if (travelled >= TURN_PX) return { hidden: !state.hidden, mark: at };
  // Still going the same way: the turn is measured from here.
  return travelled < 0 ? { hidden: state.hidden, mark: at } : state;
}
