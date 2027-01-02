import { hostRequestRows, type HostVenueRequestRow, type WaitingRow } from '@duncit/utils';

import { useRequestWatch } from '@/components/venue-request-toast/useRequestWatch';
import { HostVenueRequestUpdatesDocument } from '@/graphql/host-request-toast';
import { graphqlRequest } from '@/services/graphql.client';

import { toHostUpdate } from './toHostUpdate';

const load = async (): Promise<HostVenueRequestRow[]> => {
  const res = await graphqlRequest(HostVenueRequestUpdatesDocument, {}, { auth: true });
  return hostRequestRows(res.hostVenueRequestUpdates.map(toHostUpdate));
};

// Every row the server sends is this host's to act on.
const SOURCE = {
  load,
  waiting: (rows: readonly HostVenueRequestRow[]) => rows,
  component: 'hostRequestToast',
};

/** What this host has to hear about their venue requests, re-read while `enabled`. */
export function useHostRequests(
  enabled: boolean,
  routeName: string,
): WaitingRow<HostVenueRequestRow>[] {
  return useRequestWatch<HostVenueRequestRow>(enabled, routeName, SOURCE);
}
