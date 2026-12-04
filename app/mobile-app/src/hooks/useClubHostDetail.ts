import { useCallback, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { toSetClubHostEngagementVariables, type HostEngagementValues } from '@duncit/forms/schemas';

import { ClubAdminHostDetailDocument, SetClubHostEngagementDocument } from '@/graphql/club-hosts';
import { graphqlRequest } from '@/services/graphql.client';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useReloadableQuery } from './useReloadableQuery';

/** One host of the club in full. */
export type ClubHostDetail = NonNullable<
  ResultOf<typeof ClubAdminHostDetailDocument>['clubAdminHostDetail']
>;

export interface ClubHostDetailState {
  host: ClubHostDetail | null;
  isLoading: boolean;
  hasError: boolean;
  /** Loaded, and the user does not host this club. */
  notFound: boolean;
  refetch: () => void;
  /** Files the host under a status; rejects with the server's refusal. Re-reads the host after. */
  saveEngagement: (values: HostEngagementValues) => Promise<void>;
}

/**
 * Club Admin › Your Clubs › Hosts › one host, as state: the host's contacts,
 * score, history and engagement, and the save of that engagement — the same
 * query and mutation the Partners console's page runs (rule 27).
 */
export function useClubHostDetail(clubId: string, userId: string): ClubHostDetailState {
  const [host, setHost] = useState<ClubHostDetail | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);

  const load = useCallback(async () => {
    const res = await graphqlRequest(
      ClubAdminHostDetailDocument,
      { club_id: clubId, user_id: userId },
      { auth: true },
    );
    setHost(res.clubAdminHostDetail ?? null);
    setLoaded(true);
    setHasError(false);
  }, [clubId, userId]);

  const { isLoading, refetch } = useReloadableQuery(load, {
    enabled: Boolean(clubId && userId),
    onError: () => setHasError(true),
  });

  const saveEngagement = async (values: HostEngagementValues) => {
    await graphqlRequest(
      SetClubHostEngagementDocument,
      toSetClubHostEngagementVariables(clubId, userId, values),
      { auth: true },
    );
    await refetch();
  };

  return {
    host,
    isLoading,
    hasError,
    notFound: loaded && !hasError && host === null,
    refetch: () => fireAndForget(refetch()),
    saveEngagement,
  };
}
