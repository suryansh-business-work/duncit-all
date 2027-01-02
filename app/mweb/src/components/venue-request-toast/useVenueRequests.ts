import { awaitingVenueRequests, type PendingVenueRequest, type WaitingVenueRequest } from '@duncit/utils';

import { apolloClient } from '../../apollo';
import { VENUE_REQUESTS_WAITING_LIST } from './queries';
import { useRequestWatch } from './useRequestWatch';

const load = async (): Promise<PendingVenueRequest[]> => {
  // Not cached: the requests page keeps its own, fuller copy of this list.
  const { data } = await apolloClient.query({ query: VENUE_REQUESTS_WAITING_LIST, fetchPolicy: 'no-cache' });
  return data?.venueSlotRequests ?? [];
};

const SOURCE = { load, waiting: awaitingVenueRequests, component: 'venueRequestToast' };

/** The requests waiting on this venue owner, re-read while `enabled`. */
export function useVenueRequests(enabled: boolean): WaitingVenueRequest[] {
  return useRequestWatch<PendingVenueRequest>(enabled, SOURCE);
}
