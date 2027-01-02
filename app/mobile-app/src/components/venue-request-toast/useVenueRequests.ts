import {
  awaitingVenueRequests,
  type PendingVenueRequest,
  type WaitingVenueRequest,
} from '@duncit/utils';

import { VenueRequestsWaitingListDocument } from '@/graphql/venue-request-toast';
import { graphqlRequest } from '@/services/graphql.client';

import { useRequestWatch } from './useRequestWatch';

const load = async (): Promise<PendingVenueRequest[]> => {
  const res = await graphqlRequest(VenueRequestsWaitingListDocument, {}, { auth: true });
  return res.venueSlotRequests;
};

const SOURCE = { load, waiting: awaitingVenueRequests, component: 'venueRequestToast' };

/** The requests waiting on this venue owner, re-read while `enabled`. RN twin of mWeb's hook. */
export function useVenueRequests(enabled: boolean, routeName: string): WaitingVenueRequest[] {
  return useRequestWatch<PendingVenueRequest>(enabled, routeName, SOURCE);
}
