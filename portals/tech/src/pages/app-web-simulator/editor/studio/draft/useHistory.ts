import { useCallback, useReducer, useRef, useState } from 'react';
import type { Timeline } from '../../../composition/timeline';

const KEPT = 80;

/**
 * The timeline on screen, and the ones before and after it. Changes with the
 * same key one after another are one step back: typing a word is undone as a
 * word, not letter by letter.
 */
export function useHistory(first: Timeline) {
  const [timeline, setTimeline] = useState(first);
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  const current = useRef(first);
  const past = useRef<Timeline[]>([]);
  const future = useRef<Timeline[]>([]);
  const lastKey = useRef<string | null>(null);

  const show = useCallback((next: Timeline) => {
    current.current = next;
    setTimeline(next);
    rerender();
  }, []);

  /** A new timeline that can be undone. */
  const push = useCallback(
    (next: Timeline, key: string | null = null) => {
      const joins = key !== null && key === lastKey.current;
      if (!joins) past.current = [...past.current.slice(-(KEPT - 1)), current.current];
      lastKey.current = key;
      future.current = [];
      show(next);
    },
    [show],
  );

  /** One step back or forward; null when there is none. */
  const step = useCallback(
    (from: typeof past, to: typeof past): Timeline | null => {
      const next = from.current.at(-1);
      if (!next) return null;
      from.current = from.current.slice(0, -1);
      to.current = [...to.current, current.current];
      lastKey.current = null;
      show(next);
      return next;
    },
    [show],
  );

  const undo = useCallback(() => step(past, future), [step]);
  const redo = useCallback(() => step(future, past), [step]);

  return { timeline, current, show, push, undo, redo, canUndo: past.current.length > 0, canRedo: future.current.length > 0 };
}
