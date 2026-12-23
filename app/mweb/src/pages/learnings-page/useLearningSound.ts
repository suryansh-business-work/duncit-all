import { useCallback, useEffect, useState } from 'react';

export interface LearningSound {
  /** What plays right now: the member's wish, unless the browser is still holding sound back. */
  on: boolean;
  /** The browser refused sound (no tap on the page yet), so the reel plays on muted. */
  blocked: boolean;
  toggle: () => void;
  /** A play() with sound was refused. */
  block: () => void;
  /** The member tapped: sound may play now. */
  unblock: () => void;
}

/**
 * The reel's sound: on from the start, like the app. A browser may refuse it
 * until the first tap; the wish is kept, and any tap on the page brings it back.
 */
export function useLearningSound(): LearningSound {
  const [wanted, setWanted] = useState(true);
  const [blocked, setBlocked] = useState(false);
  const block = useCallback(() => setBlocked(true), []);
  const unblock = useCallback(() => setBlocked(false), []);

  useEffect(() => {
    if (!blocked) return undefined;
    document.addEventListener('click', unblock);
    return () => document.removeEventListener('click', unblock);
  }, [blocked, unblock]);

  const toggle = useCallback(() => {
    if (blocked) setBlocked(false);
    else setWanted((on) => !on);
  }, [blocked]);

  return { on: wanted && !blocked, blocked, toggle, block, unblock };
}
