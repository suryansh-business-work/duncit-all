import { useMemo } from 'react';
import { useAdminLocations } from '@duncit/location';
import { clubCityName } from '@duncit/utils';

export interface GigCity {
  id: string;
  name: string;
}

/** The cities of the admin Location list, named as clubs and pods name them. */
export function useGigCities(): GigCity[] {
  const { locations } = useAdminLocations();
  return useMemo(
    () =>
      locations.map((location) => ({
        id: location.id,
        name: clubCityName({ id: location.id, city: location.city, location_name: location.location_name ?? '' }),
      })),
    [locations],
  );
}
