import { useCallback } from 'react';

import type { VenueSmartPlanQuery } from '@/generated/graphql/graphql';
import { graphqlRequest } from '@/services/graphql.client';

import { useVenueSmartLoad } from '../devices/useVenueSmartLoad';
import { VenueSmartPlanDocument } from './queries';

export type VenuePlanRead = VenueSmartPlanQuery;
export type VenuePlanStatus = VenueSmartPlanQuery['venuePlanStatus'];

/** One venue's plan; nothing is asked while there is no venue to ask about. */
export function useVenuePlan(venueId: string | null) {
  const fetcher = useCallback(
    () => graphqlRequest(VenueSmartPlanDocument, { venue_id: venueId as string }, { auth: true }),
    [venueId],
  );
  return useVenueSmartLoad<VenuePlanRead>(venueId ? fetcher : null, 'loadPlan');
}
