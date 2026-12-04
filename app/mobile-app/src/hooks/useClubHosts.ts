import { useCallback, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';

import {
  ClubAdminClubHostsSummaryDocument,
  ClubAdminClubHostsTableDocument,
} from '@/graphql/club-hosts';
import { graphqlRequest } from '@/services/graphql.client';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useReloadableQuery } from './useReloadableQuery';
import { useTablePage, type TablePageState } from './useTablePage';

/** One host of the club — a row of the Hosts list. */
export type ClubHostRow = ResultOf<
  typeof ClubAdminClubHostsTableDocument
>['clubAdminClubHostsTable']['rows'][number];

/** Counts over every host of the club. */
export type ClubHostsSummary = ResultOf<
  typeof ClubAdminClubHostsSummaryDocument
>['clubAdminClubHostsSummary'];

export interface ClubHostsState {
  summary: ClubHostsSummary | null;
  summaryLoading: boolean;
  summaryError: boolean;
  refetchSummary: () => void;
  hosts: TablePageState<ClubHostRow>;
}

const PAGE_SIZE = 20;

/**
 * Club Admin › Your Clubs › Hosts, as state: the summary counted over EVERY
 * host (so the inactive notice never counts only the page on screen) and the
 * hosts themselves, searched and paged on the server — the same two queries
 * the Partners console's page reads (rule 27).
 */
export function useClubHosts(clubId: string, search = ''): ClubHostsState {
  const [summary, setSummary] = useState<ClubHostsSummary | null>(null);
  const [summaryError, setSummaryError] = useState(false);

  const loadSummary = useCallback(async () => {
    const res = await graphqlRequest(
      ClubAdminClubHostsSummaryDocument,
      { club_id: clubId },
      { auth: true },
    );
    setSummary(res.clubAdminClubHostsSummary);
    setSummaryError(false);
  }, [clubId]);

  const { isLoading: summaryLoading, refetch: refetchSummary } = useReloadableQuery(loadSummary, {
    enabled: Boolean(clubId),
    onError: () => setSummaryError(true),
  });

  const fetcher = useCallback(
    (page: number) =>
      graphqlRequest(
        ClubAdminClubHostsTableDocument,
        { club_id: clubId, query: { search: search || null, page, page_size: PAGE_SIZE } },
        { auth: true },
      ).then((res) => res.clubAdminClubHostsTable),
    [clubId, search],
  );
  const hosts = useTablePage(fetcher);

  return {
    summary,
    summaryLoading,
    summaryError,
    refetchSummary: () => fireAndForget(refetchSummary()),
    hosts,
  };
}
