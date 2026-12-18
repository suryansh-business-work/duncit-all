import { useCallback, useMemo, useState } from 'react';
import * as Crypto from 'expo-crypto';
import { logs } from '@duncit/logs';

import type {
  CameraSignIn,
  LanCamera,
  LanCameraDiscovery,
  StreamCheck,
} from '@/venueSmart/cameras/lanCameraDiscovery.types';
import { readCameraCredentials } from './credentials';
import { lanSocketsAvailable, multicastProbe } from './lanSockets';
import { streamAnswers } from './streamCheck';
import { DEFAULT_RTSP_PORT, probeMessage, uniqueMatches, type ProbeMatch } from './wsDiscovery';

/** How long a search listens for cameras answering. */
export const SEARCH_MS = 3000;

/**
 * A found device as the add form fills it in. ONVIF answers with the device's
 * address, not its stream: the RTSP port starts at the usual 554 and the path
 * is left for the camera's own page (reading it needs the camera's sign-in).
 * A recorder starts at channel 1.
 */
export const lanCameraOf = (match: ProbeMatch): LanCamera => ({
  name: match.name,
  host: match.host,
  port: DEFAULT_RTSP_PORT,
  path: '',
  channel: match.recorder ? 1 : null,
});

/**
 * The network search (ONVIF WS-Discovery over UDP multicast) and the RTSP
 * stream check (OPTIONS/DESCRIBE over TCP), on this phone. A build without the
 * native sockets says `supported: false` and does nothing. The check signs in
 * with what the form holds, else with the sign-in this phone's secure store
 * keeps for that address; either is used in memory for the check only.
 */
export function useLanDiscovery(): LanCameraDiscovery {
  const supported = useMemo(lanSocketsAvailable, []);
  const [searching, setSearching] = useState(false);
  const [cameras, setCameras] = useState<readonly LanCamera[]>([]);

  const search = useCallback(async () => {
    if (!supported) return;
    setSearching(true);
    try {
      const answers = await multicastProbe(probeMessage(Crypto.randomUUID()), SEARCH_MS);
      setCameras(uniqueMatches(answers).map(lanCameraOf));
    } catch (error) {
      logs.mobileApp.warn('venue-smart', 'lanSearch', {
        message: error instanceof Error ? error.message : 'unknown',
      });
      setCameras([]);
    } finally {
      setSearching(false);
    }
  }, [supported]);

  const checkStream = useCallback(
    async (
      camera: Pick<LanCamera, 'host' | 'port' | 'path'>,
      signIn?: CameraSignIn | null,
    ): Promise<StreamCheck> => {
      if (!supported) return 'UNSUPPORTED';
      const credentials = signIn ?? (await readCameraCredentials(camera.host, camera.port));
      return (await streamAnswers(camera, credentials)) ? 'OK' : 'UNREACHABLE';
    },
    [supported],
  );

  return useMemo(
    () => ({ supported, searching, cameras, search, checkStream }),
    [supported, searching, cameras, search, checkStream],
  );
}
