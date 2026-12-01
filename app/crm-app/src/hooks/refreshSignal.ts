import { createContext, useEffect, useRef, useState } from 'react';

/**
 * A number a screen bumps when what it shows may be out of date (it came back
 * to the front after Add note, Follow-up or Edit). Every useGqlQuery under it
 * reads its answer again and keeps showing the old one meanwhile. 0 outside a
 * provider: nothing to do.
 */
export const RefreshSignal = createContext(0);

/** Calls `refresh` whenever the signal moves on, never for the first one seen. */
export function useOnRefreshSignal(signal: number, refresh: () => void): void {
  const seen = useRef(signal);
  useEffect(() => {
    if (seen.current === signal) return;
    seen.current = signal;
    refresh();
  }, [signal, refresh]);
}

/** A signal and the way to bump it, for the screen that provides it. */
export function useRefreshSignal(): readonly [number, () => void] {
  const [signal, setSignal] = useState(0);
  const [bump] = useState(() => () => setSignal((n) => n + 1));
  return [signal, bump];
}
