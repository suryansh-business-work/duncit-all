import { venueSmartFlagReader, type VenueSmartFlagKey } from '@duncit/utils';

import { usePublicFeatureFlags } from '@/hooks/useFeatureFlag';

/**
 * Reads Venue Smart's flags (their effective state: each switch AND the Venue
 * Studio group's). A flag the list does not have yet, or a list still loading,
 * reads as off: the server refuses a switched-off feature anyway.
 */
export function useVenueSmartFlags(): (flag: VenueSmartFlagKey) => boolean {
  return venueSmartFlagReader(usePublicFeatureFlags());
}
