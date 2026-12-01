import { useEffect } from 'react';

/** Where a parent keeps its open child's reload; empty until the child is on screen. */
export interface ReloadRef {
  current: (() => void) | null;
}

/** Hands a list's reload to the parent that holds the actions above it. */
export function useReloadRef(ref: ReloadRef, reload: () => void) {
  useEffect(() => {
    ref.current = reload;
  }, [ref, reload]);
}
