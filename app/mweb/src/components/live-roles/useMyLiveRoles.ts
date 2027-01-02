import { useEffect } from 'react';
import { useQuery } from '@apollo/client/react';
import { logs } from '@duncit/logs';
import type { LiveRoles } from './liveRoleGroups';
import { MY_LIVE_ROLES } from './queries';

/** How often the counts on the bar are read again while the tab is being looked at. */
export const LIVE_ROLES_POLL_MS = 60_000;

/**
 * What is live for this member, read when Home opens and once a minute while it
 * is on screen. A failed read is logged and leaves what was there, which with
 * nothing read yet means Home looks as it always has.
 */
export function useMyLiveRoles() {
  const { data, error, refetch } = useQuery<{ myLiveRoles: LiveRoles }>(MY_LIVE_ROLES, {
    fetchPolicy: 'cache-and-network',
    pollInterval: LIVE_ROLES_POLL_MS,
    skipPollAttempt: () => document.hidden,
  });
  useEffect(() => {
    if (error) logs.mWeb.warn('home', 'myLiveRoles', { error });
  }, [error]);
  const reload = () => {
    refetch().catch((failure: unknown) => logs.mWeb.warn('home', 'myLiveRoles', { error: failure }));
  };
  return { roles: data?.myLiveRoles, reload };
}
