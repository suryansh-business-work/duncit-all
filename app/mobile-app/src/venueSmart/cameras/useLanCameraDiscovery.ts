import type { LanCameraDiscovery, StreamCheck } from './lanCameraDiscovery.types';

export type { LanCamera, LanCameraDiscovery, StreamCheck } from './lanCameraDiscovery.types';

const NOTHING_FOUND: LanCameraDiscovery = {
  supported: false,
  searching: false,
  cameras: [],
  search: async () => undefined,
  checkStream: async (): Promise<StreamCheck> => 'UNSUPPORTED',
};

/**
 * The network search and stream check, for the camera set-up screens. The
 * Duncit app has no native UDP/TCP sockets, so it answers "not on this phone"
 * and an empty list. Venue Studio swaps this one specifier
 * (`@/venueSmart/cameras/useLanCameraDiscovery`) for its camera runtime's
 * ONVIF WS-Discovery and RTSP check (metro, jest and tsconfig agree).
 */
export function useLanCameraDiscovery(): LanCameraDiscovery {
  return NOTHING_FOUND;
}
