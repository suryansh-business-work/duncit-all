import { useCallback, useEffect } from 'react';

import { graphqlRequest } from '@/services/graphql.client';
import { fireAndForget } from '@/utils/fire-and-forget';

import { useVenueSmartLoad } from '@/venueSmart/devices/useVenueSmartLoad';
import type { RuntimeCamera } from './pipeline/cameraConfig';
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

/** How often a running camera looks whether the owner changed its set-up. */
export const CAMERA_CHECK_MS = 15_000;

/** What counting is set up by: a check that finds the same leaves the running camera alone. */
const setUpOf = (camera: RuntimeCamera) =>
  JSON.stringify([
    camera.name,
    camera.area,
    camera.purpose,
    camera.counting_line,
    camera.table_zones,
    camera.settings,
  ]);

/** One camera with its door line, table zones and rate, as counting needs it; followed while it runs. */
export function useRuntimeCamera(id: string, token: string) {
  const fetcher = useCallback(async () => {
    const answer = await graphqlRequest(RuntimeCameraDocument, { id, deviceSession: token });
    return answer.venueCameraSource;
  }, [id, token]);
  const camera = useVenueSmartLoad(fetcher, 'runtimeCamera');
  const { data, setData } = camera;
  useEffect(() => {
    if (!data) return undefined;
    const check = async () => {
      const next = await fetcher();
      if (setUpOf(next) !== setUpOf(data)) setData(next);
    };
    // A failed check is logged and changes nothing: the camera runs on as it is.
    const timer = setInterval(() => fireAndForget(check()), CAMERA_CHECK_MS);
    return () => clearInterval(timer);
  }, [fetcher, data, setData]);
  return camera;
}
