import { useCallback, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { logs } from '@duncit/logs';

import type { VenueSetupInput } from '@/generated/graphql/graphql';
import {
  UpdateVenueSetupDocument,
  VenueSetupConfigDocument,
  VenueSetupDocument,
} from '@/graphql/venue-setup';
import { useReloadableQuery } from '@/hooks/useReloadableQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';

export type SetupVenue = NonNullable<ResultOf<typeof VenueSetupDocument>['myVenue']>;
export type SetupConfig = ResultOf<typeof VenueSetupConfigDocument>['venueRegistrationConfig'];

/**
 * One venue as a Venue Options setup page edits it, the catalogue it picks
 * from, and the one save — the RN twin of the Partner app's useVenueSetupForm.
 * `save` re-reads the venue after the write, so the form starts again from
 * what the server stored; a refused save rejects for the page to word.
 */
export function useVenueSetup(venueId: string) {
  const { t } = useTranslation();
  const [venue, setVenue] = useState<SetupVenue | null>(null);
  const [config, setConfig] = useState<SetupConfig | null>(null);
  const [error, setError] = useState<string | null>(null);

  const readVenue = useCallback(async () => {
    const data = await graphqlRequest(VenueSetupDocument, { venue_id: venueId }, { auth: true });
    setVenue(data.myVenue ?? null);
  }, [venueId]);

  const load = useCallback(async () => {
    const [, configData] = await Promise.all([
      readVenue(),
      graphqlRequest(VenueSetupConfigDocument, undefined, { auth: true }),
    ]);
    setConfig(configData.venueRegistrationConfig);
    setError(null);
  }, [readVenue]);

  const { isLoading, refetch } = useReloadableQuery(load, {
    onError: (e) => setError(toErrorMessage(e, t('partners.venueSetup.loadFailed'))),
  });

  const save = useCallback(
    async (input: VenueSetupInput) => {
      try {
        await graphqlRequest(
          UpdateVenueSetupDocument,
          { venue_id: venueId, input },
          { auth: true },
        );
      } catch (e) {
        logs.mobileApp.warn('venueSetup', 'save', { error: e, venue_id: venueId });
        throw e;
      }
      await readVenue();
    },
    [venueId, readVenue],
  );

  return { venue, config, isLoading: isLoading && !venue, error, refetch, save };
}
