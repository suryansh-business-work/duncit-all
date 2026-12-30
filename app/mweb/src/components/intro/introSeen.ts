import { logs } from '@duncit/logs';

/** Set once the first-visit slider has been left by either door. */
export const INTRO_SEEN_KEY = 'duncit.intro.seen';

/** Storage a browser refuses (private mode, blocked cookies) counts as seen: a
 * slider that could not remember being left would return on every visit. */
export function hasSeenIntro(): boolean {
  try {
    return localStorage.getItem(INTRO_SEEN_KEY) !== null;
  } catch (error) {
    logs.mWeb.warn('intro', 'readSeen', { error });
    return true;
  }
}

export function markIntroSeen(): void {
  try {
    localStorage.setItem(INTRO_SEEN_KEY, '1');
  } catch (error) {
    logs.mWeb.warn('intro', 'markSeen', { error });
  }
}
