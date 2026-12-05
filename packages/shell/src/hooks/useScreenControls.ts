import { useCallback, useEffect, useState } from 'react';
import { createLogger, fireAndForget } from '@duncit/logs';

const LOGGER = createLogger('portal');

/**
 * Full screen for a wall screen (a kitchen TV, the office's live users board):
 * one press hides the browser's own bars, and
 * the button follows the browser when the person leaves with Esc instead. A
 * browser that refuses (a TV without the API, a press the browser did not count
 * as a gesture) is logged and the board simply stays in its window.
 */
export function useFullscreen() {
  const [on, setOn] = useState(() => Boolean(globalThis.document?.fullscreenElement));
  const supported = Boolean(globalThis.document?.fullscreenEnabled);

  useEffect(() => {
    const sync = () => setOn(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  const toggle = useCallback(async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch (error) {
      LOGGER.warn('screen-controls', 'fullscreen', { error });
    }
  }, []);

  return { on, supported, toggle };
}

interface WakeLockLike {
  release: () => Promise<void>;
}

interface WakeLockNavigator {
  wakeLock?: { request: (type: 'screen') => Promise<WakeLockLike> };
}

/**
 * Keeps a TV's screen from dimming while a board is open. The browser lets
 * go of the lock whenever the tab is hidden, so it is asked for again each time
 * the board comes back into view. Where the API does not exist nothing happens.
 */
export function useWakeLock() {
  useEffect(() => {
    const wakeLock = (globalThis.navigator as WakeLockNavigator | undefined)?.wakeLock;
    if (!wakeLock) return undefined;
    let lock: WakeLockLike | null = null;
    let active = true;

    const acquire = async () => {
      if (!active || document.visibilityState !== 'visible') return;
      try {
        lock = await wakeLock.request('screen');
      } catch (error) {
        LOGGER.warn('screen-controls', 'wake-lock', { error });
      }
    };
    const onVisible = () => fireAndForget(acquire(), LOGGER, 'screen-controls', 'wake-lock');

    onVisible();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisible);
      if (lock) fireAndForget(lock.release(), LOGGER, 'screen-controls', 'wake-lock.release');
    };
  }, []);
}
