import { useCallback, useEffect, useState, type RefObject } from 'react';
import { isOutOfView, MINI_THRESHOLDS, showsMini } from './learningMini';

interface Args {
  /** The video it is for: closing the small player is remembered against it. */
  videoId: string;
  playing: boolean;
  ended: boolean;
  enabled: boolean;
  /** Full screen or picture-in-picture: the video is already off the page. */
  suspended: boolean;
}

/** The videos whose small player was closed, for as long as the page is open. */
const closed = new Set<string>();

/**
 * Watches the player's place on the page (not the video itself, which never
 * moves in the DOM): once it has scrolled mostly out of view while the video
 * plays, `mini` is true and the stage floats. Pausing from the small player
 * keeps it there; a video paused on the page never floats; closing it holds for
 * that video.
 */
export function useLearningMiniPlayer(placeRef: RefObject<HTMLElement | null>, { videoId, playing, ended, enabled, suspended }: Args) {
  const [outOfView, setOutOfView] = useState(false);
  const [dismissed, setDismissed] = useState(() => closed.has(videoId));
  const [floated, setFloated] = useState(false);

  useEffect(() => {
    const place = placeRef.current;
    if (!place || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry) setOutOfView(isOutOfView(entry));
      },
      { threshold: MINI_THRESHOLDS },
    );
    observer.observe(place);
    return () => observer.disconnect();
  }, [placeRef]);

  const mini = showsMini({ running: playing || (floated && !ended), enabled, outOfView, dismissed, suspended });
  useEffect(() => setFloated(mini), [mini]);

  const dismiss = useCallback(() => {
    closed.add(videoId);
    setDismissed(true);
  }, [videoId]);
  const backToPlayer = useCallback(() => {
    const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    placeRef.current?.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
  }, [placeRef]);

  return { mini, dismiss, backToPlayer };
}
