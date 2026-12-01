import { useCallback, useMemo, useState } from 'react';
import { keyOf, type PlannerPost } from './planner';

/** The server's own limit on one bulk change (social.calendar.bulk.ts). */
export const MAX_PICKED = 100;

type Picked = ReadonlyMap<string, PlannerPost>;
const NONE: Picked = new Map();

function without(picked: Picked, key: string): Picked {
  const next = new Map(picked);
  next.delete(key);
  return next;
}

/** The posts ticked for a bulk change; null while posts are not being selected. */
export function useSelection(onFull: () => void) {
  const [picked, setPicked] = useState<Picked | null>(null);

  const toggle = useCallback(
    (post: PlannerPost) => {
      const current = picked ?? NONE;
      const key = keyOf(post);
      if (current.has(key)) return setPicked(without(current, key));
      if (current.size >= MAX_PICKED) return onFull();
      return setPicked(new Map(current).set(key, post));
    },
    [onFull, picked]
  );

  return useMemo(
    () => ({
      picked,
      toggle,
      /** Start selecting, or stop and forget what was ticked. */
      setSelecting: (on: boolean) => setPicked(on ? NONE : null),
      clear: () => setPicked(NONE),
      /** Tick these, as many as one change takes. */
      pickAll: (posts: readonly PlannerPost[]) => setPicked(new Map(posts.slice(0, MAX_PICKED).map((post) => [keyOf(post), post]))),
    }),
    [picked, toggle]
  );
}
