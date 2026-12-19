import { useCallback, useEffect } from 'react';
import { VENUE_CAMERA_REFRESH_MS } from '@duncit/utils';

import type {
  VenueSmartCameraDetailFragment,
  VenueSmartCamerasQuery,
} from '@/generated/graphql/graphql';
import { graphqlRequest } from '@/services/graphql.client';
import { fireAndForget } from '@/utils/fire-and-forget';

import { useVenueSmartLoad } from '../devices/useVenueSmartLoad';
import { useReloadOnReturn } from '../tables/useFloorQuery';
import { VenueSmartCameraDocument, VenueSmartCamerasDocument } from './queries';

export type CameraListItem = VenueSmartCamerasQuery['venueCameraSources']['sources'][number];
export type CameraDetail = VenueSmartCameraDetailFragment;

/** The venue's cameras, every kind, asked for once. */
export const loadCameras = async (venueId: string): Promise<readonly CameraListItem[]> =>
  (await graphqlRequest(VenueSmartCamerasDocument, { venue_id: venueId }, { auth: true }))
    .venueCameraSources.sources;

/** The venue's cameras, every kind. */
export function useCameras(venueId: string) {
  const fetcher = useCallback(() => loadCameras(venueId), [venueId]);
  const cameras = useVenueSmartLoad<readonly CameraListItem[]>(fetcher, 'loadCameras');
  useReloadOnReturn(cameras.retry);
  return cameras;
}

/**
 * One camera with everything its page edits, asked again every 15 seconds so
 * its state stays true while the page is open. A refresh that fails leaves the
 * page as it is, and one that a save overtook is dropped.
 */
export function useCamera(id: string) {
  const fetcher = useCallback(
    async () =>
      (await graphqlRequest(VenueSmartCameraDocument, { id }, { auth: true })).venueCameraSource,
    [id],
  );
  const camera = useVenueSmartLoad<CameraDetail>(fetcher, 'loadCamera');
  const { data, setData } = camera;
  useEffect(() => {
    if (!data) return undefined;
    let current = true;
    const refresh = async () => {
      const next = await fetcher();
      if (current) setData(next);
    };
    const timer = setInterval(() => fireAndForget(refresh()), VENUE_CAMERA_REFRESH_MS);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [fetcher, data, setData]);
  return camera;
}
