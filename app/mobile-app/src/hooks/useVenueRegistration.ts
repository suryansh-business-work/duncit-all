import { useCallback, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';

import {
  VenueRegistrationConfigDocument,
  VenueRegistrationDocument,
} from '@/graphql/venue-registration';
import { useReloadableQuery } from '@/hooks/useReloadableQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';

type RegistrationData = ResultOf<typeof VenueRegistrationDocument>;
export type RegistrationVenue = NonNullable<RegistrationData['myVenue']>;
export type RegistrationConfig = ResultOf<
  typeof VenueRegistrationConfigDocument
>['venueRegistrationConfig'];

export interface RegistrationRecord {
  /** The venue the form opens on; null for a new application. */
  venue: RegistrationVenue | null;
  /** Asked for a venue the owner does not have. */
  notFound: boolean;
  locations: RegistrationData['locations'];
  account: { name: string; email: string };
  config: RegistrationConfig;
}

/** A new application resumes the owner's open draft; a named venue always opens as it is. */
const isOpenDraft = (venue: RegistrationVenue | null) =>
  venue?.status === 'DRAFT' || venue?.status === 'REJECTED';

function toRecord(
  data: RegistrationData,
  config: RegistrationConfig,
  venueId: string | null,
): RegistrationRecord {
  const mine = data.myVenue ?? null;
  const { me } = data;
  const joined = [me?.first_name, me?.last_name].filter(Boolean).join(' ');
  return {
    venue: venueId || isOpenDraft(mine) ? mine : null,
    notFound: Boolean(venueId) && !mine,
    locations: data.locations,
    account: { name: me?.full_name || joined, email: me?.email ?? '' },
    config,
  };
}

/**
 * What the venue form opens on: the owner's venue (or their open draft, or
 * nothing), their account, the cities and the server's lists and limits.
 * `venueId` null starts a new application.
 */
export function useVenueRegistration(venueId: string | null) {
  const { t } = useTranslation();
  const [record, setRecord] = useState<RegistrationRecord | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [data, config] = await Promise.all([
      graphqlRequest(VenueRegistrationDocument, { venue_id: venueId }, { auth: true }),
      graphqlRequest(VenueRegistrationConfigDocument, undefined, { auth: true }),
    ]);
    setRecord(toRecord(data, config.venueRegistrationConfig, venueId));
    setError(null);
  }, [venueId]);
  const { refetch } = useReloadableQuery(load, {
    onError: (e) => setError(toErrorMessage(e, t('partners.venueSetup.loadFailed'))),
  });
  return { record, error, refetch };
}
