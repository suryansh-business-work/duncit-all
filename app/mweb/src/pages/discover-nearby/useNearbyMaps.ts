import { useCallback, useEffect, useState } from 'react';
import { logs } from '@duncit/logs';
import { getGoogleMapsApiKey } from '../../config/runtimeConfig';
import { loadGoogleMaps, type MapsApi } from './googleMaps';

export interface NearbyMaps {
  maps: MapsApi | null;
  failed: boolean;
  retry: () => void;
}

/** The Maps script, loaded on this page only, with a retry for a failed load. */
export function useNearbyMaps(): NearbyMaps {
  const [maps, setMaps] = useState<MapsApi | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    loadGoogleMaps(getGoogleMapsApiKey())
      .then((api) => live && setMaps(api))
      .catch((error: unknown) => {
        logs.mWeb.warn('discoverNearby', 'mapsLoad', { error });
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setFailed(false);
    setAttempt((n) => n + 1);
  }, []);

  return { maps, failed, retry };
}
