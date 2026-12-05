import { useEffect, useState } from 'react';
import { createLogger } from '@duncit/logs';
import { loadGoogleMaps, useGoogleMapsApiKey, type MapsApi } from '@duncit/location';

const LOGGER = createLogger('portal');

export type MapsState = { kind: 'loading' } | { kind: 'no-key' } | { kind: 'failed' } | { kind: 'ready'; maps: MapsApi };

/** The Maps API for the runtime key the Tech console serves; a missing key and a failed script are told apart. */
export function useMapsApi(): MapsState {
  const key = useGoogleMapsApiKey();
  const [state, setState] = useState<MapsState>({ kind: 'loading' });

  useEffect(() => {
    if (!key) {
      setState({ kind: 'no-key' });
      return undefined;
    }
    let live = true;
    setState({ kind: 'loading' });
    loadGoogleMaps(key).then(
      (maps) => live && setState({ kind: 'ready', maps }),
      (error: unknown) => {
        LOGGER.warn('live-users', 'maps.load', { error });
        if (live) setState({ kind: 'failed' });
      }
    );
    return () => {
      live = false;
    };
  }, [key]);

  return state;
}
