import { useMemo } from 'react';
import { useFeatureFlags } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import type { StudioFlagState } from '@duncit/utils';
import { useHiddenVenueFlags } from '@duncit/venue-smart/features';

/** The server's public feature flags as the Studio catalogue reads them. Shares the one cached flags query. */
export function useServerStudioFlags(): readonly StudioFlagState[] {
  const flags = useFeatureFlags();
  return useMemo(() => Object.entries(flags).map(([key, enabled]) => ({ key, enabled })), [flags]);
}

/**
 * What leaves this partner's menus (`studioOptionsFor`'s `flags`): an option
 * whose Studio flag a staff console switched off, and one the venue owner
 * switched off on Choose features. The sidebar, the All options page and the
 * search all read it, as mWeb and the native app do.
 */
export function useStudioFlags(): readonly StudioFlagState[] {
  const server = useServerStudioFlags();
  const hidden = useHiddenVenueFlags(useUserData().user?.roles);
  return useMemo(() => [...server, ...hidden], [server, hidden]);
}
