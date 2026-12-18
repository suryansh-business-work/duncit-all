import { useMemo, useRef } from 'react';
import { randomUUID } from 'expo-crypto';

/**
 * One client op id per user action. `take(key)` answers the same id until
 * `done(key)`, so a retried tap (same key: same bill, same amount) reaches the
 * server with the id it already applied and is never charged twice.
 */
export function useOpIds() {
  const ids = useRef(new Map<string, string>());
  return useMemo(
    () => ({
      take(key: string): string {
        const known = ids.current.get(key);
        if (known) return known;
        const id = randomUUID();
        ids.current.set(key, id);
        return id;
      },
      done(key: string) {
        ids.current.delete(key);
      },
    }),
    [],
  );
}
