import { useEffect } from 'react';
import { useQuery } from '@apollo/client/react';
import { AUTO_POD_ACTION_COUNTS } from '@duncit/auto-pods';
import { logs } from '@duncit/logs';
import type { NavBadge } from '@duncit/shell';
import { autoPodModeCount, type AutoPodActionCounts, type PartnerStudioMode } from '@duncit/utils';
import { WAITING_BADGE_LABEL_KEY } from './useVenueRequestsWaiting';

const LOGGER = logs.portal['partners-app'];

/** The studio option the count belongs to, in every studio that has one. */
export const AUTO_PODS_OPTION_KEY = 'auto-pods';

/**
 * The red count beside Auto Pods: offers waiting on the partner in the studio
 * that is open (the same `myAutoPodActionCounts` mWeb and the app read). Read
 * only while the `auto_pods` flag is on and a Host, Venue or Club Admin studio
 * is open; a failed read shows no badge and is logged.
 */
export function useAutoPodsWaiting(mode: PartnerStudioMode | undefined, enabled: boolean): NavBadge | null {
  const counted = enabled && (mode === 'HOST' || mode === 'VENUE' || mode === 'CLUB');
  const { data, error } = useQuery<{ myAutoPodActionCounts: AutoPodActionCounts }>(AUTO_POD_ACTION_COUNTS, {
    skip: !counted,
    fetchPolicy: 'cache-and-network',
  });

  useEffect(() => {
    if (counted && error) LOGGER.warn('AppShell', 'useAutoPodsWaiting', { message: error.message });
  }, [counted, error]);

  if (!counted || !mode) return null;
  const count = autoPodModeCount(data?.myAutoPodActionCounts, mode);
  return count > 0 ? { count, labelKey: WAITING_BADGE_LABEL_KEY } : null;
}
