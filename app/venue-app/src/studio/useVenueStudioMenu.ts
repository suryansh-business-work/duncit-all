import { useMemo } from 'react';
import type { PartnerStudioMode, StudioOptionItem } from '@duncit/utils';

import { useFeatureFlag } from '@/hooks/useFeatureFlag';
import { useMe } from '@/hooks/useMe';
import { useStudioMenu } from '@/hooks/useStudioMenu';

/** Venue Studio holds one studio: the venue one. Host, club and brand stay in the Duncit app. */
export const VENUE_ONLY: readonly PartnerStudioMode[] = ['VENUE'];

/**
 * The member app's Studio menu for the venue studio alone — the same shared
 * catalogue, Admin app flags, Auto Pods flag, red counts and "open" behaviour
 * as the Duncit app's Venue Options screen, so nothing is listed or hidden
 * differently here.
 */
export function useVenueStudioMenu() {
  const meRoles = useMe().data?.me?.roles;
  const roles = useMemo(() => meRoles ?? [], [meRoles]);
  const autoPods = useFeatureFlag('auto_pods');
  const menu = useStudioMenu('VENUE', roles, VENUE_ONLY, autoPods);
  const items = useMemo(() => menu.sections.flatMap((section) => section.items), [menu.sections]);
  return { ...menu, items, roles };
}

/** Opens one of the venue studio's options the way the Studio menu does. */
export const venueEntry = (item: StudioOptionItem) => ({ mode: 'VENUE' as const, item });
