import { useMutation, useQuery } from '@apollo/client/react';
import type { BannerKitValues } from '@duncit/forms/schemas';
import type { BannerKitEntity } from './banner-kit-form';
import {
  OWNER_HOST_BANNER_KIT,
  OWNER_VENUE_BANNER_KIT,
  UPDATE_HOST_BANNER_KIT,
  UPDATE_VENUE_BANNER_KIT,
  type BannerKitRecord,
} from './queries';

/**
 * The signed-in partner's own banner kit — their host profile's, or the picked
 * venue's — and its save. A save re-reads the kit: the server normalises what
 * it stores (the handle, the order), and the form must show exactly that. A
 * failed save rejects, so the form words the failure where the partner looks.
 * Native twin: hooks/useBannerKit.
 */
export function useBannerKit(entity: BannerKitEntity, venueId = '') {
  const host = useQuery(OWNER_HOST_BANNER_KIT, { skip: entity !== 'HOST', fetchPolicy: 'cache-and-network' });
  const venue = useQuery(OWNER_VENUE_BANNER_KIT, {
    variables: { venue_id: venueId },
    skip: entity !== 'VENUE',
    fetchPolicy: 'cache-and-network',
  });
  const [saveHost] = useMutation(UPDATE_HOST_BANNER_KIT);
  const [saveVenue] = useMutation(UPDATE_VENUE_BANNER_KIT);
  const read = entity === 'HOST' ? host : venue;
  const record: BannerKitRecord | null = (entity === 'HOST' ? host.data?.myHost : venue.data?.myVenue) ?? null;

  const save = async (id: string, input: BannerKitValues) => {
    if (entity === 'HOST') await saveHost({ variables: { host_id: id, input } });
    else await saveVenue({ variables: { venue_id: id, input } });
    await read.refetch();
  };

  return {
    record,
    loading: read.loading && !read.data,
    error: read.error,
    refetch: read.refetch,
    save,
  };
}
