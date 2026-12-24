import { useCallback, useEffect, useState, type RefObject } from 'react';
import { isOutOfView, MINI_THRESHOLDS, showsMini, stillDismissed } from './learningMini';

interface Args {
  started: boolean;
  enabled: boolean;
  /** Full screen or picture-in-picture: the video is already off the page. */
  suspended: boolean;
}

/**
 * Watches the player's place on the page (not the video itself, which never
 * moves in the DOM): once it has scrolled mostly out of view, `mini` is true
 * and the stage floats. Closing it holds until the player is back in view.
 */
export function useLearningMiniPlayer(placeRef: RefObject<HTMLElement | null>, { started, enabled, suspended }: Args) {
  const [outOfView, setOutOfView] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const place = placeRef.current;
    if (!place || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        const out = isOutOfView(entry);
        setOutOfView(out);
        setDismissed((was) => stillDismissed(was, out));
      },
      { threshold: MINI_THRESHOLDS },
    );
    observer.observe(place);
    return () => observer.disconnect();
  }, [placeRef]);

  const dismiss = useCallback(() => setDismissed(true), []);
  const backToPlayer = useCallback(() => {
    const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    placeRef.current?.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
  }, [placeRef]);

  return { mini: showsMini({ started, enabled, outOfView, dismissed, suspended }), dismiss, backToPlayer };
}
