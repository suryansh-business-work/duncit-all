import { useEffect, useMemo, useState } from 'react';
import type { RunStep } from '../../lib/types';
import { momentsOf, stepsAt } from './replay';

export const SPEEDS = [0.5, 1, 2, 4] as const;
const BEAT_MS = 700;

/** The replay of a run: where it stands, whether it plays, and the steps as they were then. */
export function useReplay(steps: readonly RunStep[]) {
  const moments = useMemo(() => momentsOf(steps), [steps]);
  /** Null: the run as it is now. */
  const [position, setPosition] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<number>(1);

  useEffect(() => {
    if (!playing) return undefined;
    const timer = setInterval(() => setPosition((at) => Math.min((at ?? 0) + 1, moments.length)), BEAT_MS / speed);
    return () => clearInterval(timer);
  }, [playing, speed, moments.length]);
  useEffect(() => {
    if (playing && position !== null && position >= moments.length) setPlaying(false);
  }, [playing, position, moments.length]);

  const shown = useMemo(() => (position === null ? [...steps] : stepsAt(steps, moments, position)), [steps, moments, position]);
  const toggle = () => {
    if (!playing && (position === null || position >= moments.length)) setPosition(0);
    setPlaying(!playing);
  };
  const seek = (at: number) => {
    setPlaying(false);
    setPosition(at);
  };
  const stop = () => {
    setPlaying(false);
    setPosition(null);
  };
  return { moments, position, playing, speed, shown, toggle, seek, stop, setSpeed };
}

export type Replay = ReturnType<typeof useReplay>;
