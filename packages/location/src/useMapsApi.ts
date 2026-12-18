import { useEffect, useState } from 'react';
import { loadGoogleMaps, type MapsApi } from './googleMapsJs';
import { useGoogleMapsApiKey } from './queries';

export type MapsState = { kind: 'loading' } | { kind: 'no-key' } | { kind: 'failed' } | { kind: 'ready'; maps: MapsApi };

/**
 * The Maps API for the key the Tech portal serves; a missing key and a failed
 * script are told apart. `onFailed` is for the caller's own log: pass a stable
 * function, since a new one loads the script's state again.
 */
export function useMapsApi(onFailed: (error: unknown) => void): MapsState {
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
        onFailed(error);
        if (live) setState({ kind: 'failed' });
      }
    );
    return () => {
      live = false;
    };
  }, [key, onFailed]);

  return state;
}
