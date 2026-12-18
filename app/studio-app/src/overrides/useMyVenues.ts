import { useState } from 'react';

/*
  What `@/hooks/useMyVenues` means inside the studio apps (metro, jest and
  tsconfig point that one specifier here). The member hook is imported by its
  real path: through the alias it would load this file again.
*/
import { useMyVenues as useOwnerVenues } from '../../../mobile-app/src/hooks/useMyVenues';
import { useDeviceSessionStore } from '../venueSmart/device/deviceSession.store';

export { useVenueList } from '../../../mobile-app/src/hooks/useMyVenues';

type MyVenues = ReturnType<typeof useOwnerVenues>;

const keepVenue = () => undefined;

/**
 * A paired venue device's answer: the one venue it serves, from its session,
 * with nothing to load and nothing to switch (it has no account to list
 * venues with). The Venue Smart screens read only `venueId`, `isLoading` and
 * `error`; a device never shows the venue picker.
 */
function useDeviceVenues(): MyVenues {
  const venueId = useDeviceSessionStore((s) => s.session?.venueId ?? null);
  return {
    venues: [],
    venue: null,
    venueId,
    selectVenue: keepVenue,
    isLoading: false,
    error: null,
  };
}

/**
 * The owner's venues and the picked one (the member hook, unchanged) — or, on
 * a paired venue device, the device's venue. Which of the two is fixed when the
 * screen mounts: the navigator swaps every screen when this phone is paired or
 * unpaired, so one screen never moves between the two, and a device never asks
 * the server for an owner's venue list it could not read.
 */
export function useMyVenues(): MyVenues {
  const [useVenues] = useState(() =>
    useDeviceSessionStore.getState().session ? useDeviceVenues : useOwnerVenues,
  );
  return useVenues();
}
