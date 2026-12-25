/** When the player turns into the small floating one. */

/** The share of the player that must stay on screen for it to count as "in view". */
export const MINI_VISIBLE_RATIO = 0.25;

/** The thresholds an IntersectionObserver reports at, so the ratio is told as the player slides away. */
export const MINI_THRESHOLDS = [0, 0.1, 0.25, 0.5, 0.75, 1];

/** True when so little of the player is on screen that it should float. */
export const isOutOfView = (entry: Pick<IntersectionObserverEntry, 'isIntersecting' | 'intersectionRatio'>): boolean =>
  !entry.isIntersecting || entry.intersectionRatio < MINI_VISIBLE_RATIO;

export interface MiniInputs {
  /** The video is playing, or was paused from the small player itself. */
  running: boolean;
  /** The viewer allows the mini player. */
  enabled: boolean;
  outOfView: boolean;
  /** The viewer closed it for this video. */
  dismissed: boolean;
  /** Full screen, or picture-in-picture: the video is already on its own. */
  suspended: boolean;
}

export const showsMini = ({ running, enabled, outOfView, dismissed, suspended }: MiniInputs): boolean =>
  running && enabled && outOfView && !dismissed && !suspended;
