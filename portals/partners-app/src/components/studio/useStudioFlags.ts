import { useMemo } from 'react';
import { useFeatureFlags } from '@duncit/app-settings';
import type { StudioFlagState } from '@duncit/utils';

/**
 * The server's public feature flags as the Studio catalogue reads them
 * (`studioOptionsFor`'s `flags`): an option whose Studio flag a staff console
 * switched off leaves the sidebar, the All options page and the search here,
 * as it does in mWeb and the native app. Shares the one cached flags query.
 */
export function useStudioFlags(): readonly StudioFlagState[] {
  const flags = useFeatureFlags();
  return useMemo(() => Object.entries(flags).map(([key, enabled]) => ({ key, enabled })), [flags]);
}
