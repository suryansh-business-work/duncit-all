import { useCallback, useEffect, useState } from 'react';
import * as Location from 'expo-location';
import { logs } from '@duncit/logs';

import { useLocationStore } from '@/stores/location.store';

export interface LatLng {
  lat: number;
  lng: number;
}

export type NearbyCentre =
  | { status: 'locating' }
  | { status: 'ready'; centre: LatLng; city?: string }
  | { status: 'failed' };

/** Ask the OS where the device is; null when the permission is refused. */
async function devicePoint(): Promise<LatLng | null> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (permission.status !== 'granted') return null;
  const position = await Location.getCurrentPositionAsync({});
  return { lat: position.coords.latitude, lng: position.coords.longitude };
}

/** The header city's centre, from the OS geocoder; null when it finds nothing or there is no city. */
async function cityPoint(city: string, country: string): Promise<LatLng | null> {
  if (!city) return null;
  const [hit] = await Location.geocodeAsync([city, country].filter(Boolean).join(', '));
  return hit ? { lat: hit.latitude, lng: hit.longitude } : null;
}

/**
 * Where the Discover map is centred: the device's location, or — when that is
 * refused or fails — the city picked in the header, geocoded. Neither: the
 * screen asks for one (`failed`); `retry` asks the device again. mWeb twin:
 * pages/discover-nearby/useNearbyCentre.
 */
export function useNearbyCentre(): NearbyCentre & { retry: () => void } {
  const city = useLocationStore((s) => s.cityLabel);
  const country = useLocationStore((s) => s.countryName);
  const [state, setState] = useState<NearbyCentre>({ status: 'locating' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    const settle = (next: NearbyCentre) => {
      if (live) setState(next);
    };
    devicePoint()
      .catch((error: unknown) => {
        logs.mobileApp.warn('discoverNearby', 'devicePoint', { error });
        return null;
      })
      .then(async (point) => {
        if (point) return settle({ status: 'ready', centre: point });
        const fallback = await cityPoint(city, country);
        settle(fallback ? { status: 'ready', centre: fallback, city } : { status: 'failed' });
      })
      .catch((error: unknown) => {
        logs.mobileApp.warn('discoverNearby', 'cityGeocode', { error });
        settle({ status: 'failed' });
      });
    return () => {
      live = false;
    };
  }, [attempt, city, country]);

  const retry = useCallback(() => {
    setState({ status: 'locating' });
    setAttempt((n) => n + 1);
  }, []);

  return { ...state, retry };
}
