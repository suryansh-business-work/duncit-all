/** When the player turns into the small floating one. */

/** The share of the player that must stay on screen for it to count as "in view". */
export const MINI_VISIBLE_RATIO = 0.25;

/** The thresholds an IntersectionObserver reports at, so the ratio is told as the player slides away. */
export const MINI_THRESHOLDS = [0, 0.1, 0.25, 0.5, 0.75, 1];

/** True when so little of the player is on screen that it should float. */
export const isOutOfView = (entry: Pick<IntersectionObserverEntry, 'isIntersecting' | 'intersectionRatio'>): boolean =>
  !entry.isIntersecting || entry.intersectionRatio < MINI_VISIBLE_RATIO;

export interface MiniInputs {
  /** The player has been started (playing now, or paused part-way) and not closed. */
  started: boolean;
  /** The viewer allows the mini player. */
  enabled: boolean;
  outOfView: boolean;
  /** The viewer closed it for this stretch of scrolling. */
  dismissed: boolean;
  /** Full screen, or picture-in-picture: the video is already on its own. */
  suspended: boolean;
}

export const showsMini = ({ started, enabled, outOfView, dismissed, suspended }: MiniInputs): boolean =>
  started && enabled && outOfView && !dismissed && !suspended;

/** A close lasts until the player is back in view; scrolling away again floats it again. */
export const stillDismissed = (dismissed: boolean, outOfView: boolean): boolean => dismissed && outOfView;
