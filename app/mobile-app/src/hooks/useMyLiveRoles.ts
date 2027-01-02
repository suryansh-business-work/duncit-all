import { useCallback, useEffect, useState } from 'react';
import { logs } from '@duncit/logs';

import { MyLiveRolesDocument } from '@/graphql/live-roles';
import { useRefreshRegistration } from '@/components/PullToRefresh';
import { graphqlRequest } from '@/services/graphql.client';
import type { MyLiveRoles } from '@/utils/live-roles';

/** How often the counts on the bar are read again while it is being looked at. */
export const LIVE_ROLES_POLL_MS = 60_000;

/**
 * What is live for this member, read when Home comes into view and once a
 * minute while it stays there. A failed read is logged and leaves what was
 * there: against a server without the query that is nothing at all, so Home
 * looks as it always has.
 */
export function useMyLiveRoles(watching: boolean) {
  const [roles, setRoles] = useState<MyLiveRoles | null>(null);

  const refetch = useCallback(async () => {
    try {
      const data = await graphqlRequest(MyLiveRolesDocument, undefined, { auth: true });
      setRoles(data.myLiveRoles);
    } catch (error) {
      logs.mobileApp.warn('home', 'myLiveRoles', { error });
    }
  }, []);

  useEffect(() => {
    if (!watching) return undefined;
    refetch();
    const timer = setInterval(refetch, LIVE_ROLES_POLL_MS);
    return () => clearInterval(timer);
  }, [watching, refetch]);

  useRefreshRegistration(refetch);

  return { roles, refetch };
}
