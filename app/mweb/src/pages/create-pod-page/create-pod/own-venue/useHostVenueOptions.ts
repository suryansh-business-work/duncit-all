import { useQuery } from '@apollo/client/react';
import { HOST_VENUE_OPTIONS, type HostVenueOptions } from './queries';

/** The venue choice Create Pod may offer; null until the server answers. */
export function useHostVenueOptions(): HostVenueOptions | null {
  const { data } = useQuery(HOST_VENUE_OPTIONS, { fetchPolicy: 'cache-and-network' });
  return data?.hostVenueOptions ?? null;
}
