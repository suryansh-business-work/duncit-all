import { useCallback, useEffect, useRef, useState } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';
import type { VenueCameraPurpose } from '@duncit/gql-types';
import { fireAndForget } from '@duncit/logs';
import { joinedVenueCamera, nextVenueCameraName, VENUE_CAMERA_JOIN_CHECK_MS, VENUE_CAMERA_NAME_KEY, venueCameraPairingInput } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import { useSmartHost } from '../common/host';
import { useSmartAction } from '../common/useSmartAction';
import { WEB_CREATE_PAIRING_CODE, type PairingCode } from '../devices/devices.documents';
import { WEB_CAMERAS } from './cameras.documents';

/**
 * "Another phone" as a camera: shows a QR at once, under the next free name
 * ("Door camera 2"), and watches for the phone that scans it. `onJoined` gets
 * the new camera, already set up.
 */
export function usePairCamera(venueId: string, purpose: VenueCameraPurpose, onJoined: (cameraId: string) => void) {
  const { t } = useFloorCopy();
  const { logger } = useSmartHost();
  const client = useApolloClient();
  const [create] = useMutation(WEB_CREATE_PAIRING_CODE);
  const { busy, error, run } = useSmartAction(t, 'venueSmartCameras.common.saveFailed', 'pairCamera');
  /** The QR on screen, with the cameras the venue had before the first one: any other one is the phone that joined. */
  const [shown, setShown] = useState<{ code: PairingCode; before: readonly { id: string }[] } | null>(null);
  const first = useRef<readonly { id: string }[] | null>(null);

  const load = useCallback(async () => {
    const { data } = await client.query({ query: WEB_CAMERAS, variables: { venue_id: venueId }, fetchPolicy: 'no-cache' });
    // Not knowing what is there is a failure, never "nothing is there".
    if (!data) throw new Error(t('venueSmartCameras.common.loadFailed'));
    return data.venueCameraSources.sources;
  }, [client, venueId, t]);

  const renew = useCallback(async () => {
    const made = await run(async () => {
      const cameras = await load();
      first.current ??= cameras;
      const before = first.current;
      const name = nextVenueCameraName(t(VENUE_CAMERA_NAME_KEY[purpose]), cameras);
      const { data } = await create({ variables: { input: venueCameraPairingInput(venueId, 'CAMERA' as const, { name, purpose }) } });
      // No code is a failure too: it must never leave the step waiting for a QR that is not coming.
      if (!data) throw new Error(t('venueSmartCameras.common.saveFailed'));
      return { code: data.createVenuePairingCode, before };
    });
    if (made) setShown(made);
  }, [run, load, t, purpose, create, venueId]);

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    fireAndForget(renew(), logger, 'venue-smart', 'pairCamera');
  }, [renew, logger]);

  const joined = useRef(onJoined);
  joined.current = onJoined;
  useEffect(() => {
    if (!shown) return undefined;
    // A slow check can answer after the next one, or after this step was left: only one answer counts.
    let over = false;
    const check = async () => {
      const camera = joinedVenueCamera(shown.before, await load());
      if (!camera || over) return;
      over = true;
      clearInterval(timer);
      joined.current(camera.id);
    };
    const timer = setInterval(() => fireAndForget(check(), logger, 'venue-smart', 'pairCameraJoined'), VENUE_CAMERA_JOIN_CHECK_MS);
    return () => {
      over = true;
      clearInterval(timer);
    };
  }, [shown, load, logger]);

  return { code: shown?.code ?? null, busy, error, renew };
}
