import { useApolloClient, useQuery } from '@apollo/client/react';
import { EM_DASH, useApolloTableFetch } from '@duncit/table';
import {
  CLUB_ADMIN_HOST_PODS_TABLE,
  CLUB_HOST_VENUE_NAMES,
  hostPodsFilter,
  type HostPodsListProps,
} from '@duncit/club-hosts';
import PodsTable, { type PodRowBase } from '../../components/PodsTable';

interface Props extends HostPodsListProps {
  clubId: string;
  hostId: string;
}

/**
 * One tab of the host's pods, through the same PodsTable the club's pods page
 * renders: the club's own pods table (clubAdminPodsTable, club-scoped on the
 * server) pinned to this host and narrowed to the tab's lifecycle bucket.
 */
export default function PartnerHostPods({ clubId, hostId, tab, lifecycle, emptyText }: Readonly<Props>) {
  const client = useApolloClient();
  const venues = useQuery<{ publicVenues: Array<{ id: string; venue_name: string }> }>(CLUB_HOST_VENUE_NAMES, {
    fetchPolicy: 'cache-first',
  });
  const fetchRows = useApolloTableFetch<PodRowBase>(
    client,
    CLUB_ADMIN_HOST_PODS_TABLE,
    'clubAdminPodsTable',
    {
      extraFilters: [hostPodsFilter(hostId)],
      extraVariables: { club_id: clubId, lifecycle },
    },
    [clubId, hostId, lifecycle],
  );
  const venueName = (id?: string | null) =>
    venues.data?.publicVenues.find((venue) => venue.id === id)?.venue_name ?? EM_DASH;

  return (
    <PodsTable<PodRowBase>
      tableId={`partners-club-host-pods-${tab}`}
      fetchRows={fetchRows}
      venueName={venueName}
      emptyText={emptyText}
    />
  );
}
