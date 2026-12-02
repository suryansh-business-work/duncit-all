import { useCallback, useEffect, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { logs } from '@duncit/logs';
import type { LatLngLiteral, MapsApi } from './googleMaps';
import { NEARBY_CITY, type NearbyCityData } from './queries';

export type NearbyCentre =
  | { status: 'locating' }
  | { status: 'ready'; centre: LatLngLiteral; city?: string }
  | { status: 'failed' };

type Device = 'pending' | 'denied' | LatLngLiteral;
type CityPoint = 'pending' | 'failed' | LatLngLiteral;

/**
 * Where the map is centred: the device's location, or — when that is refused
 * or unavailable — the city picked in the header, found with the Maps
 * geocoder. Neither: the page asks for one (`failed`). `retry` asks the device again.
 */
export function useNearbyCentre(maps: MapsApi | null, locationId: string): NearbyCentre & { retry: () => void } {
  const [device, setDevice] = useState<Device>('pending');
  const [cityPoint, setCityPoint] = useState<CityPoint>('pending');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!('geolocation' in navigator)) {
      setDevice('denied');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => setDevice({ lat: position.coords.latitude, lng: position.coords.longitude }),
      () => setDevice('denied'),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 },
    );
  }, [attempt]);

  const wantsCity = device === 'denied' && Boolean(locationId);
  const { data, loading } = useQuery<NearbyCityData>(NEARBY_CITY, {
    variables: { id: locationId },
    skip: !wantsCity,
    fetchPolicy: 'cache-first',
  });
  const city = data?.location;

  useEffect(() => {
    if (!maps || !city) return;
    let live = true;
    new maps.Geocoder()
      .geocode({ address: [city.city, city.state, city.country].filter(Boolean).join(', ') })
      .then(({ results }) => {
        const at = results[0]?.geometry.location;
        if (live) setCityPoint(at ? { lat: at.lat(), lng: at.lng() } : 'failed');
      })
      .catch((error: unknown) => {
        logs.mWeb.warn('discoverNearby', 'cityGeocode', { error });
        if (live) setCityPoint('failed');
      });
    return () => {
      live = false;
    };
  }, [maps, city]);

  const retry = useCallback(() => {
    setDevice('pending');
    setCityPoint('pending');
    setAttempt((n) => n + 1);
  }, []);

  if (typeof device === 'object') return { status: 'ready', centre: device, retry };
  if (device === 'pending') return { status: 'locating', retry };
  if (!wantsCity || (!loading && !city) || cityPoint === 'failed') return { status: 'failed', retry };
  if (cityPoint === 'pending') return { status: 'locating', retry };
  return { status: 'ready', centre: cityPoint, city: city?.city, retry };
}
