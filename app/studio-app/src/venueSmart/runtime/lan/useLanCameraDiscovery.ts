import type { LanCameraDiscovery } from '@/venueSmart/cameras/lanCameraDiscovery.types';
import { useLanDiscovery } from './useLanDiscovery';

export type {
  LanCamera,
  LanCameraDiscovery,
  StreamCheck,
} from '@/venueSmart/cameras/lanCameraDiscovery.types';

/**
 * Venue Studio's answer to the camera set-up screens' network search
 * (`@/venueSmart/cameras/useLanCameraDiscovery`, swapped in by metro, jest and
 * tsconfig): the member app has no native sockets and says "not on this
 * phone", while this app searches with ONVIF and checks RTSP streams.
 */
export function useLanCameraDiscovery(): LanCameraDiscovery {
  return useLanDiscovery();
}
