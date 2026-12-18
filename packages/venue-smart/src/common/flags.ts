import { useMemo } from 'react';
import { useFeatureFlags, useFeatureFlagState } from '@duncit/app-settings';
import { VENUE_SMART_FLAGS, venueSmartFlagReader, type VenueSmartFlagKey } from '@duncit/utils';

export interface SmartFlags {
  /** The flag list has not answered yet. */
  pending: boolean;
  /** A flag's effective state; one the list does not have reads as off. */
  isOn: (flag: VenueSmartFlagKey) => boolean;
}

/** Venue Smart's flags from the one cached public flag list (each switch AND the Venue Studio group's). */
export function useSmartFlags(): SmartFlags {
  const { pending } = useFeatureFlagState(VENUE_SMART_FLAGS.DEVICES);
  const flags = useFeatureFlags();
  const isOn = useMemo(() => venueSmartFlagReader(Object.entries(flags).map(([key, enabled]) => ({ key, enabled }))), [flags]);
  return { pending, isOn };
}
