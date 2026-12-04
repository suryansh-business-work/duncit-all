import { useCallback } from 'react';
import { CLUB_ADMIN_HOST_PODS_TABLE, hostPodsFilter, type ClubHostPodRow, type HostPodsListProps } from '@duncit/club-hosts';
import PagedListBody from '../../components/club-admin/PagedListBody';
import { usePagedRows } from '../../components/club-admin/usePagedRows';
import HostPodRow from './HostPodRow';

const PAGE_SIZE = 20;

interface Props extends HostPodsListProps {
  clubId: string;
  hostId: string;
}

/**
 * One tab of the host's pods as a "Load more" card list: the club's own pods
 * table (clubAdminPodsTable, club-scoped on the server) pinned to this host
 * and narrowed to the tab's lifecycle bucket — the same query and filter the
 * Partners console's PodsTable pages with.
 */
export default function HostPodsList({ clubId, hostId, lifecycle, emptyText }: Readonly<Props>) {
  const variables = useCallback(
    (page: number) => ({
      club_id: clubId,
      lifecycle,
      query: { page, page_size: PAGE_SIZE, filters: [hostPodsFilter(hostId)] },
    }),
    [clubId, hostId, lifecycle],
  );
  const list = usePagedRows<ClubHostPodRow>({
    document: CLUB_ADMIN_HOST_PODS_TABLE,
    field: 'clubAdminPodsTable',
    variables,
  });

  return (
    <PagedListBody
      loading={list.loading}
      error={list.error}
      count={list.rows.length}
      hasMore={list.hasMore}
      emptyText={emptyText}
      onLoadMore={list.loadMore}
    >
      {list.rows.map((pod) => (
        <HostPodRow key={pod.id} pod={pod} to={`/clubs/${clubId}/pods/${pod.id}`} />
      ))}
    </PagedListBody>
  );
}
