import { useEffect, useRef } from 'react';

/**
 * Calls `onChange` each time `key` changes after the first render — a wizard's
 * step, so the surface can open the next step at its top like a new page. The
 * surface decides what "the top" is: mWeb scrolls its shell pane, the portal
 * its `<main>`. Omitted, nothing happens.
 */
export function useStepChange(key: unknown, onChange?: () => void): void {
  const previous = useRef(key);
  useEffect(() => {
    if (Object.is(previous.current, key)) return;
    previous.current = key;
    onChange?.();
  }, [key, onChange]);
}
