import { useCallback, useEffect, useRef, useState } from 'react';
import {
  joinedVenueCamera,
  nextVenueCameraName,
  VENUE_CAMERA_JOIN_CHECK_MS,
  VENUE_CAMERA_NAME_KEY,
  venueCameraPairingInput,
} from '@duncit/utils';

import {
  VenueDeviceRole,
  type CreateVenueSmartPairingCodeMutation,
  type VenueCameraPurpose,
} from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { fireAndForget } from '@/utils/fire-and-forget';

import { CreateVenueSmartPairingCodeDocument } from '../devices/queries';
import { useVenueSmartAction } from '../devices/useVenueSmartAction';
import { loadCameras } from './useCameras';

export type PairingCode = CreateVenueSmartPairingCodeMutation['createVenuePairingCode'];

/** A code for a phone that becomes this camera, under the next free name ("Door camera 2"). */
export async function cameraPairingCode(
  venueId: string,
  purpose: VenueCameraPurpose,
  t: (key: string) => string,
  cameras: readonly { name: string }[],
): Promise<PairingCode> {
  const name = nextVenueCameraName(t(VENUE_CAMERA_NAME_KEY[purpose]), cameras);
  const input = venueCameraPairingInput(venueId, VenueDeviceRole.Camera, { name, purpose });
  const made = await graphqlRequest(CreateVenueSmartPairingCodeDocument, { input }, { auth: true });
  return made.createVenuePairingCode;
}

/**
 * "Another phone" as a camera: shows a code at once and watches for the phone
 * that scans it. `onJoined` gets the new camera, already set up.
 */
export function usePairCamera(
  venueId: string,
  purpose: VenueCameraPurpose,
  onJoined: (cameraId: string) => void,
) {
  const { t } = useTranslation();
  const { busy, error, run } = useVenueSmartAction(
    'pairCamera',
    t('venueSmartCameras.common.saveFailed'),
  );
  /** The code on screen, with the cameras the venue had before the first one: any other one is the phone that joined. */
  const [shown, setShown] = useState<{
    code: PairingCode;
    before: readonly { id: string }[];
  } | null>(null);
  const first = useRef<readonly { id: string }[] | null>(null);

  const renew = useCallback(async () => {
    const made = await run(async () => {
      const cameras = await loadCameras(venueId);
      first.current ??= cameras;
      const before = first.current;
      return { code: await cameraPairingCode(venueId, purpose, t, cameras), before };
    });
    if (made) setShown(made);
  }, [run, venueId, purpose, t]);

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    fireAndForget(renew());
  }, [renew]);

  const joined = useRef(onJoined);
  joined.current = onJoined;
  useEffect(() => {
    if (!shown) return undefined;
    // A slow check can answer after the next one, or after this step was left: only one answer counts.
    let over = false;
    const check = async () => {
      const camera = joinedVenueCamera(shown.before, await loadCameras(venueId));
      if (!camera || over) return;
      over = true;
      clearInterval(timer);
      joined.current(camera.id);
    };
    const timer = setInterval(() => fireAndForget(check()), VENUE_CAMERA_JOIN_CHECK_MS);
    return () => {
      over = true;
      clearInterval(timer);
    };
  }, [shown, venueId]);

  return { code: shown?.code ?? null, busy, error, renew: () => fireAndForget(renew()) };
}
