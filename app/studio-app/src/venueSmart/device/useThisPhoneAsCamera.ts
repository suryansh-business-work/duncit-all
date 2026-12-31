import type { VenueCameraPurpose } from '@/generated/graphql/graphql';
import { fireAndForget } from '@/utils/fire-and-forget';
import { cameraPairingCode } from '@/venueSmart/cameras/usePairCamera';
import { loadCameras } from '@/venueSmart/cameras/useCameras';
import { useVenueSmartAction } from '@/venueSmart/devices/useVenueSmartAction';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

import { useDeviceSessionStore } from './deviceSession.store';
import { acceptPairing, previewPairing } from './pairing';

/**
 * Turns the owner's own phone into a camera of the venue: it makes the pairing
 * code and answers it itself. Keeping the session is what switches the app
 * over to the Camera tab, where the camera starts by itself.
 */
export function useThisPhoneAsCamera(venueId: string) {
  const { t } = useStudioCopy();
  const { busy, error, run } = useVenueSmartAction(
    'thisPhoneCamera',
    t('venueSmartCameras.common.saveFailed'),
  );
  const start = (purpose: VenueCameraPurpose) =>
    fireAndForget(
      run(async () => {
        const { code } = await cameraPairingCode(venueId, purpose, t, await loadCameras(venueId));
        const session = await acceptPairing(code, await previewPairing(code));
        await useDeviceSessionStore.getState().start(session);
      }),
    );
  return { busy, error, start };
}
