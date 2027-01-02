import { hostRequestRows, type HostVenueRequestRow, type WaitingRow } from '@duncit/utils';

import { apolloClient } from '../../apollo';
import { useRequestWatch } from '../venue-request-toast/useRequestWatch';
import { HOST_VENUE_REQUEST_UPDATES } from './queries';

const load = async (): Promise<HostVenueRequestRow[]> => {
  const { data } = await apolloClient.query({ query: HOST_VENUE_REQUEST_UPDATES, fetchPolicy: 'no-cache' });
  return hostRequestRows(data?.hostVenueRequestUpdates ?? []);
};

// Every row the server sends is this host's to act on.
const SOURCE = { load, waiting: (rows: readonly HostVenueRequestRow[]) => rows, component: 'hostRequestToast' };

/** What this host has to hear about their venue requests, re-read while `enabled`. */
export function useHostRequests(enabled: boolean): WaitingRow<HostVenueRequestRow>[] {
  return useRequestWatch<HostVenueRequestRow>(enabled, SOURCE);
}
