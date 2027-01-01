/**
 * The swipe across a tab page, shared by mWeb and the app: one step along the
 * bottom bar, and the account menu once there is no tab left on that side.
 */
export type SwipeDirection = 'left' | 'right';

export const SWIPE_MENU = 'menu';

/** How far a finger travels sideways before it counts as a swipe. */
export const SWIPE_MIN_PX = 72;

/** The way the finger went, or null for a short or a mostly vertical drag. */
export function swipeDirection(dx: number, dy: number): SwipeDirection | null {
  if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy) * 2) return null;
  return dx < 0 ? 'left' : 'right';
}

/**
 * Where a swipe lands. `tabs` are in bar order: a finger moving left goes to the
 * next one, right to the one before. Null when `current` is not one of them.
 */
export function swipeDestination(
  tabs: readonly string[],
  current: string,
  direction: SwipeDirection
): string | null {
  const index = tabs.indexOf(current);
  if (index < 0) return null;
  return tabs[direction === 'left' ? index + 1 : index - 1] ?? SWIPE_MENU;
}
