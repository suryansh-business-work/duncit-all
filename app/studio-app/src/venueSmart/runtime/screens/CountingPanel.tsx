import { EmptyState } from '@/components/EmptyState';
import { useStudioCopy } from '@studio/i18n/useStudioCopy';

import { LoadStates } from '@/venueSmart/devices/LoadStates';
import { isReadyToCount } from '../pipeline/cameraConfig';
import { useRuntimeCamera } from '../useRuntimeCameras';
import { CountingView } from './CountingView';

interface Props {
  cameraId: string;
  token: string;
  onStop: () => void;
}

/** One camera, loaded fresh: counting starts once it has a door line or table boxes to count with. */
export function CountingPanel({ cameraId, token, onStop }: Readonly<Props>) {
  const { t } = useStudioCopy();
  const camera = useRuntimeCamera(cameraId, token);
  return (
    <LoadStates state={camera} testID="venue-smart-runtime-camera">
      {camera.data && isReadyToCount(camera.data) ? (
        <CountingView camera={camera.data} token={token} onStop={onStop} />
      ) : (
        <EmptyState
          testID="venue-smart-runtime-not-ready"
          icon="gesture"
          title={t('venueSmartCameras.runtime.notReady.title')}
          hint={t('venueSmartCameras.runtime.notReady.hint')}
          actionLabel={t('venueSmartCameras.common.back')}
          onAction={onStop}
          actionTestID="venue-smart-runtime-not-ready-back"
        />
      )}
    </LoadStates>
  );
}
