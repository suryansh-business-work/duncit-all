import { useCallback, useEffect, useRef, useState } from 'react';

/** How long the controls stay after the last movement while the video plays, in ms. */
export const CONTROLS_IDLE_MS = 3000;

/**
 * Whether the controls show: always while paused, while a menu is open or a
 * control has keyboard focus (`pinned`), and for a moment after any movement
 * while playing. `wake` is called by every pointer, touch and key event.
 */
export function useLearningIdleControls(playing: boolean, pinned: boolean) {
  const [awake, setAwake] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stop = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);

  const wake = useCallback(() => {
    setAwake(true);
    stop();
    timer.current = setTimeout(() => setAwake(false), CONTROLS_IDLE_MS);
  }, [stop]);

  useEffect(() => {
    if (playing && !pinned) wake();
    else {
      stop();
      setAwake(true);
    }
    return stop;
  }, [playing, pinned, wake, stop]);

  return { visible: !playing || pinned || awake, wake };
}
