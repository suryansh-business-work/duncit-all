import { useCallback, useState } from 'react';
import type { BannerKitValues } from '@duncit/forms/schemas';

import {
  OwnerHostBannerKitDocument,
  OwnerVenueBannerKitDocument,
  UpdateHostBannerKitDocument,
  UpdateVenueBannerKitDocument,
} from '@/graphql/banner-kit';
import type { BannerKitData, BannerKitEntity } from '@/forms/banner-kit/banner-kit.types';
import { useReloadableQuery } from '@/hooks/useReloadableQuery';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';

/** The venue's or the host's kit, with the record's id and name. */
export interface BannerKitRecord {
  id: string;
  name: string;
  banner_kit: BannerKitData;
}

async function readKit(entity: BannerKitEntity, venueId: string): Promise<BannerKitRecord | null> {
  if (entity === 'HOST') {
    const data = await graphqlRequest(OwnerHostBannerKitDocument, undefined, { auth: true });
    return data.myHost ?? null;
  }
  const data = await graphqlRequest(
    OwnerVenueBannerKitDocument,
    { venue_id: venueId },
    { auth: true },
  );
  return data.myVenue ?? null;
}

/**
 * The signed-in partner's own banner kit — their host profile's, or the picked
 * venue's — and its save. A save re-reads the kit: the server normalises what
 * it stores (the handle, the order), and the form must show exactly that. A
 * failed save rejects, so the form words the failure where the partner looks.
 */
export function useBannerKit(entity: BannerKitEntity, venueId = '') {
  const [record, setRecord] = useState<BannerKitRecord | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setRecord(await readKit(entity, venueId));
    setError(null);
  }, [entity, venueId]);

  const { isLoading, refetch } = useReloadableQuery(load, {
    onError: (e) => setError(toErrorMessage(e)),
  });

  const save = useCallback(
    async (id: string, input: BannerKitValues) => {
      if (entity === 'HOST') {
        await graphqlRequest(UpdateHostBannerKitDocument, { host_id: id, input }, { auth: true });
      } else {
        await graphqlRequest(UpdateVenueBannerKitDocument, { venue_id: id, input }, { auth: true });
      }
      await load();
    },
    [entity, load],
  );

  return { record, isLoading, error, refetch, save };
}
