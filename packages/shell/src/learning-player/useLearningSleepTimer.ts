import { useCallback, useEffect, useRef, useState } from 'react';

/** The sleep timer's choices, in minutes; `end` stops when the video ends. */
export const SLEEP_MINUTES = [5, 10, 15, 30, 45, 60] as const;
export type SleepMode = 'off' | 'end' | (typeof SLEEP_MINUTES)[number];

/**
 * Stops the video after a set time or at the end of it. Once it fires, the
 * timer is off again.
 */
export function useLearningSleepTimer(onElapsed: () => void) {
  const [mode, setMode] = useState<SleepMode>('off');
  const [remainingSec, setRemainingSec] = useState(0);
  const endsAt = useRef(0);
  const fire = useRef(onElapsed);
  fire.current = onElapsed;

  useEffect(() => {
    if (mode === 'off' || mode === 'end') return undefined;
    const tick = () => {
      const left = Math.max(0, Math.ceil((endsAt.current - Date.now()) / 1000));
      setRemainingSec(left);
      if (left > 0) return;
      setMode('off');
      fire.current();
    };
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [mode]);

  const choose = useCallback((next: SleepMode) => {
    endsAt.current = typeof next === 'number' ? Date.now() + next * 60_000 : 0;
    setRemainingSec(typeof next === 'number' ? next * 60 : 0);
    setMode(next);
  }, []);

  /** At the end of a video: true when the timer was waiting for it (it is then spent). */
  const spentAtEnd = useCallback((): boolean => {
    if (mode !== 'end') return false;
    setMode('off');
    return true;
  }, [mode]);

  return { mode, remainingSec, choose, spentAtEnd };
}
