import { useCallback } from 'react';

import { PodLifecycle, TableFilterOp } from '@/generated/graphql/graphql';
import { ClubAdminHostPodsTableDocument } from '@/graphql/club-hosts';
import { graphqlRequest } from '@/services/graphql.client';
import type { ClubAdminPodRow } from './useClubAdminPods';
import { useTablePage, type TablePageState } from './useTablePage';

/** The host page's two pod tabs. */
export type HostPodsTab = 'upcoming' | 'past';

const LIFECYCLE: Record<HostPodsTab, PodLifecycle> = {
  upcoming: PodLifecycle.Upcoming,
  past: PodLifecycle.Completed,
};

const PAGE_SIZE = 20;

/**
 * The host's pods in this club, one lifecycle bucket at a time: the club's own
 * pods table (club-scoped on the server) pinned to this host — the same filter
 * and lifecycle the Partners console's Upcoming / Past tabs send (rule 27).
 * Rows carry the club pods list's fields, so the same row renders them.
 */
export function useClubHostPods(
  clubId: string,
  hostId: string,
  tab: HostPodsTab,
): TablePageState<ClubAdminPodRow> {
  const fetcher = useCallback(
    (page: number) =>
      graphqlRequest(
        ClubAdminHostPodsTableDocument,
        {
          club_id: clubId,
          lifecycle: LIFECYCLE[tab],
          query: {
            page,
            page_size: PAGE_SIZE,
            filters: [{ field: 'host_user_id', op: TableFilterOp.Eq, value: hostId }],
          },
        },
        { auth: true },
      ).then((res) => res.clubAdminPodsTable),
    [clubId, hostId, tab],
  );
  return useTablePage(fetcher);
}
