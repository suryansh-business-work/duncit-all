/** What a click or tap on the picture means: pause / play, ten seconds either way, or full screen. */

/** Two taps this close (in ms) make a double tap. */
export const TAP_WINDOW_MS = 300;
/** A finger that moved further than this (in px) was scrolling, not tapping. */
export const TAP_SLOP_PX = 10;
/** How long the centred play / pause or skip mark stays, in ms. */
export const FLASH_MS = 600;

export type TapZone = 'left' | 'middle' | 'right';

/** The third of the picture a tap landed in. */
export function tapZone(x: number, width: number): TapZone {
  if (!(width > 0)) return 'middle';
  const share = x / width;
  if (share < 1 / 3) return 'left';
  return share > 2 / 3 ? 'right' : 'middle';
}

export interface TapMemory {
  at: number;
  zone: TapZone;
}

/** Whether this tap follows the last one closely enough, in the same third, to be its second. */
export function isDoubleTap(previous: TapMemory | null, at: number, zone: TapZone): boolean {
  return previous !== null && previous.zone === zone && at >= previous.at && at - previous.at <= TAP_WINDOW_MS;
}

export type DoubleTapAction = 'back' | 'forward' | 'fullscreen';

/** The edges skip, the middle goes full screen. */
export const doubleTapAction = (zone: TapZone): DoubleTapAction => ({ left: 'back', middle: 'fullscreen', right: 'forward' } as const)[zone];

/** Whether a finger travelled far enough between touching down and lifting to be a scroll. */
export const isScroll = (from: { x: number; y: number }, to: { x: number; y: number }): boolean => Math.hypot(to.x - from.x, to.y - from.y) > TAP_SLOP_PX;
