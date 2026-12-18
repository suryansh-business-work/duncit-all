import { useCallback, useMemo, useRef } from 'react';

/**
 * One client operation id per user action. The id for an action is made the
 * first time it runs and handed back on every retry of the SAME action, so a
 * double click or a retry after a dropped answer replays on the server instead
 * of making a second bill, payment or refund. It is let go once the action
 * succeeded: the next tap is a new action.
 */
export function useOpIds() {
  const ids = useRef(new Map<string, string>());
  const idFor = useCallback((action: string) => {
    const known = ids.current.get(action);
    if (known) return known;
    const fresh = globalThis.crypto.randomUUID();
    ids.current.set(action, fresh);
    return fresh;
  }, []);
  const done = useCallback((action: string) => {
    ids.current.delete(action);
  }, []);
  return useMemo(() => ({ idFor, done }), [idFor, done]);
}
