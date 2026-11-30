import { useEffect } from 'react';

/** Where a parent keeps its open child's reload. */
export interface ReloadRef {
  current: () => void;
}

/** Hands a list's reload to the parent that holds the actions above it. */
export function useReloadRef(ref: ReloadRef, reload: () => void) {
  useEffect(() => {
    ref.current = reload;
  }, [ref, reload]);
}
