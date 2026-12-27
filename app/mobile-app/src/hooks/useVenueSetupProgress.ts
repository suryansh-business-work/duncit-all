import { useCallback, useState } from 'react';
import { logs } from '@duncit/logs';
import type { VenueSetupProgressView } from '@duncit/utils';

import { VenuesSetupDocument } from '@/graphql/studio-dashboard';
import { useReloadableQuery } from '@/hooks/useReloadableQuery';
import { graphqlRequest } from '@/services/graphql.client';

/**
 * How far the picked venue is set up, or null until it is known. A failed load
 * is logged and shows nothing: the dashboard under the card does not depend on it.
 */
export function useVenueSetupProgress(venueId: string): VenueSetupProgressView | null {
  const [byVenue, setByVenue] = useState<Record<string, VenueSetupProgressView | null>>({});
  const load = useCallback(async () => {
    const data = await graphqlRequest(VenuesSetupDocument, undefined, { auth: true });
    setByVenue(
      Object.fromEntries(data.myVenues.map((venue) => [venue.id, venue.setup_progress ?? null])),
    );
  }, []);
  useReloadableQuery(load, {
    onError: (error) => logs.mobileApp.warn('venueSetup', 'progress', { error }),
  });
  return byVenue[venueId] ?? null;
}
