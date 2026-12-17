import { useCallback } from 'react';

import { graphqlRequest } from '@/services/graphql.client';

import { useVenueSmartLoad } from '@/venueSmart/devices/useVenueSmartLoad';
import {
  RuntimeCameraDocument,
  RuntimeCamerasDocument,
  RuntimeNetworkCamerasDocument,
} from './queries';

/** The phone cameras this paired phone films (the server lists a camera device only its own). */
export function useRuntimeCameras(venueId: string, token: string) {
  const fetcher = useCallback(async () => {
    const answer = await graphqlRequest(RuntimeCamerasDocument, {
      venue_id: venueId,
      deviceSession: token,
    });
    return answer.venueCameraSources.sources;
  }, [venueId, token]);
  return useVenueSmartLoad(fetcher, 'runtimeCameras');
}

/** The network cameras this AI processor runs, each ready to count (the server lists a processor only its own). */
export function useNetworkCameras(venueId: string, token: string) {
  const fetcher = useCallback(async () => {
    const answer = await graphqlRequest(RuntimeNetworkCamerasDocument, {
      venue_id: venueId,
      deviceSession: token,
    });
    return answer.venueCameraSources.sources;
  }, [venueId, token]);
  return useVenueSmartLoad(fetcher, 'runtimeNetworkCameras');
}

/** One camera with its door line, table zones and rate, as counting needs it. */
export function useRuntimeCamera(id: string, token: string) {
  const fetcher = useCallback(async () => {
    const answer = await graphqlRequest(RuntimeCameraDocument, { id, deviceSession: token });
    return answer.venueCameraSource;
  }, [id, token]);
  return useVenueSmartLoad(fetcher, 'runtimeCamera');
}
