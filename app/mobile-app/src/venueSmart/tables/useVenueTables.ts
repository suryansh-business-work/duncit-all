import { useCallback } from 'react';

import { graphqlRequest } from '@/services/graphql.client';

import { VenueSmartTablesDocument } from './queries';
import type { FloorTable } from './tableModel';
import { useFloorQuery } from './useFloorQuery';

/** The picked venue's floor plan: every live table and every floor's name. */
export interface FloorPlan {
  tables: readonly FloorTable[];
  floors: readonly string[];
}

/** The floor plan of the picked venue. */
export function useVenueTables(venueId: string) {
  const fetcher = useCallback(async (): Promise<FloorPlan> => {
    const data = await graphqlRequest(
      VenueSmartTablesDocument,
      { venue_id: venueId },
      { auth: true },
    );
    return data.venueTables;
  }, [venueId]);
  return useFloorQuery(fetcher, 'loadTables');
}
