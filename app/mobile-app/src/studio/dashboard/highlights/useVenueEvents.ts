import { useCallback, useEffect, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { logs } from '@duncit/logs';

import { useRefreshRegistration } from '@/components/PullToRefresh';
import { graphqlRequest } from '@/services/graphql.client';

import { StudioVenueEventsDocument } from '../earnings/queries';

export type VenueEvents = ResultOf<typeof StudioVenueEventsDocument>['venuePodsSummary'];

/** The picked venue's event counts; null until (or unless) they arrive. */
export function useVenueEvents(venueId: string | null) {
  const [events, setEvents] = useState<VenueEvents | null>(null);
  const [attempt, setAttempt] = useState(0);
  const refetch = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    setEvents(null);
    if (!venueId) return undefined;
    let active = true;
    graphqlRequest(StudioVenueEventsDocument, { venue_id: venueId }, { auth: true })
      .then((data) => active && setEvents(data.venuePodsSummary))
      .catch((error: unknown) =>
        logs.mobileApp.warn('studio-dashboard', 'loadVenueEvents', { error }),
      );
    return () => {
      active = false;
    };
  }, [venueId, attempt]);

  useRefreshRegistration(refetch);

  return events;
}
