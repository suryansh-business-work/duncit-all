import { useCallback, useEffect, useRef } from 'react';
import { useNavigation } from '@react-navigation/native';

import type {
  VenueSmartCameraDetailFragment,
  VenueSmartCamerasQuery,
} from '@/generated/graphql/graphql';
import { graphqlRequest } from '@/services/graphql.client';

import { useVenueSmartLoad } from '../devices/useVenueSmartLoad';
import { VenueSmartCameraDocument, VenueSmartCamerasDocument } from './queries';

export type CameraListItem = VenueSmartCamerasQuery['venueCameraSources']['sources'][number];
export type CameraDetail = VenueSmartCameraDetailFragment;

/** Runs `reload` each time the screen is shown again (back from a camera's page), not on its first showing. */
export function useReloadOnReturn(reload: () => void) {
  const navigation = useNavigation();
  const shown = useRef(false);
  useEffect(
    () =>
      navigation.addListener('focus', () => {
        if (shown.current) reload();
        shown.current = true;
      }),
    [navigation, reload],
  );
}

/** The venue's cameras, every kind. */
export function useCameras(venueId: string) {
  const fetcher = useCallback(
    async () =>
      (await graphqlRequest(VenueSmartCamerasDocument, { venue_id: venueId }, { auth: true }))
        .venueCameraSources.sources,
    [venueId],
  );
  const cameras = useVenueSmartLoad<readonly CameraListItem[]>(fetcher, 'loadCameras');
  useReloadOnReturn(cameras.retry);
  return cameras;
}

/** One camera with everything its page edits. */
export function useCamera(id: string) {
  const fetcher = useCallback(
    async () =>
      (await graphqlRequest(VenueSmartCameraDocument, { id }, { auth: true })).venueCameraSource,
    [id],
  );
  return useVenueSmartLoad<CameraDetail>(fetcher, 'loadCamera');
}
