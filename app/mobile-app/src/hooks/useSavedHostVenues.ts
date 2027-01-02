import { useCallback, useEffect, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { logs } from '@duncit/logs';

import { MyHostVenuesDocument } from '@/graphql/own-venue';
import { graphqlRequest } from '@/services/graphql.client';

type Venues = ResultOf<typeof MyHostVenuesDocument>['myHostVenues'];

/** The host's own past venues. `venues` is null until the server answers; `failed`
 * offers `retry`. mWeb twin: the query in own-venue/SavedVenuePicker. */
export function useSavedHostVenues() {
  const [venues, setVenues] = useState<Venues | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setFailed(false);
    graphqlRequest(MyHostVenuesDocument, {}, { auth: true })
      .then((res) => {
        if (active) setVenues(res.myHostVenues);
      })
      .catch((error: unknown) => {
        logs.mobileApp.warn('useSavedHostVenues', 'read', { error });
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);
  return { venues, failed, retry };
}
