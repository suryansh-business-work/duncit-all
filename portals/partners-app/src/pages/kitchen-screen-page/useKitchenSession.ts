import { useCallback, useState } from 'react';
import { logs } from '@duncit/logs';
import { venueKitchenSessionKey, type VenueKitchenRole } from '@duncit/utils';

const LOGGER = logs.portal['partners-app'];

/**
 * The staff screen's sign-in, kept on this device so a kitchen TV that reloads
 * (a power cut, a browser update) opens straight on the board. One per venue
 * and role: two screens open side by side on one device keep their own.
 *
 * A browser that refuses storage (private mode, a locked-down TV) still works
 * for as long as the tab stays open; the refusal is logged, never thrown.
 */
function read(key: string): string | null {
  try {
    return globalThis.localStorage.getItem(key);
  } catch (error) {
    LOGGER.warn('kitchen-screen', 'session.read', { error });
    return null;
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) globalThis.localStorage.removeItem(key);
    else globalThis.localStorage.setItem(key, value);
  } catch (error) {
    LOGGER.warn('kitchen-screen', 'session.write', { error });
  }
}

export function useKitchenSession(venueId: string, role: VenueKitchenRole) {
  const key = venueKitchenSessionKey(venueId, role);
  const [session, setSession] = useState<string | null>(() => read(key));

  const save = useCallback(
    (value: string) => {
      write(key, value);
      setSession(value);
    },
    [key],
  );

  const clear = useCallback(() => {
    write(key, null);
    setSession(null);
  }, [key]);

  return { session, save, clear };
}
