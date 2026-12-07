import { useEffect, useRef } from 'react';

/**
 * A ref whose element takes focus once, when it first renders: a step's heading
 * uses it so a screen reader announces where the visitor now is (WCAG 2.4.3).
 */
export function useFocusOnMount<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return ref;
}
