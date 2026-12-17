import { useCallback } from 'react';

import type { VenueSmartDevicesQuery } from '@/generated/graphql/graphql';
import { graphqlRequest } from '@/services/graphql.client';

import { VenueSmartDevicesDocument } from './queries';
import { useVenueSmartLoad } from './useVenueSmartLoad';

export type VenueSmartDeviceList = VenueSmartDevicesQuery['venueDevices'];

/** The venue's paired phones and tablets, in the server's two groups. */
export function useDevices(venueId: string) {
  const fetcher = useCallback(
    async () =>
      (await graphqlRequest(VenueSmartDevicesDocument, { venue_id: venueId }, { auth: true }))
        .venueDevices,
    [venueId],
  );
  return useVenueSmartLoad<VenueSmartDeviceList>(fetcher, 'loadDevices');
}
