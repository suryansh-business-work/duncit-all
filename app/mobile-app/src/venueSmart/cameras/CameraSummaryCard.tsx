import { Text, YStack } from 'tamagui';
import {
  venueCameraKindLabelKey,
  venueCameraPurposeLabelKey,
  venueCameraShownStatus,
} from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { VenueCameraStatus } from '@/generated/graphql/graphql';
import { useDateFormat } from '@/hooks/useDateFormat';
import { graphqlRequest } from '@/services/graphql.client';
import { useTranslation } from '@/hooks/useTranslation';

import { ActionError } from '../devices/LoadStates';
import { useVenueSmartAction } from '../devices/useVenueSmartAction';
import { cameraStatusCopy } from './cameraCopy';
import { CameraStatus } from './CameraStatus';
import {
  ReleaseVenueSmartCameraCounterDocument,
  SetVenueSmartCameraStatusDocument,
} from './queries';
import type { CameraDetail } from './useCameras';

/**
 * A camera at a glance: what it is, how it is doing and since when, which
 * phone counts it, and the two things the owner may need here — pause or
 * resume counting, and free the counter so another phone can take over. A
 * camera still waiting for its line or boxes only says that.
 */
export function CameraSummaryCard({
  camera,
  onSaved,
  onReload,
}: Readonly<{
  camera: CameraDetail;
  onSaved: (next: CameraDetail) => void;
  onReload: () => void;
}>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const action = useVenueSmartAction('cameraStatus', t('venueSmartCameras.common.saveFailed'));
  const paused = camera.status === VenueCameraStatus.Paused;
  // Nothing is counted before the set-up, so there is nothing to pause either.
  const counts = venueCameraShownStatus(camera) !== 'SETUP';

  const togglePause = async () => {
    const status = paused ? VenueCameraStatus.Online : VenueCameraStatus.Paused;
    const saved = await action.run(() =>
      graphqlRequest(SetVenueSmartCameraStatusDocument, { id: camera.id, status }, { auth: true }),
    );
    if (saved) onSaved(saved.setVenueCameraStatus);
  };
  const release = async () => {
    const freed = await action.run(() =>
      graphqlRequest(ReleaseVenueSmartCameraCounterDocument, { id: camera.id }, { auth: true }),
    );
    if (freed !== null) onReload();
  };

  return (
    <SurfaceCard testID="venue-smart-camera-summary" gap={10}>
      <Text fontSize={14} color="$muted">
        {`${t(venueCameraPurposeLabelKey(camera.purpose))} · ${t(venueCameraKindLabelKey(camera.kind))}`}
      </Text>
      <CameraStatus camera={camera} testID="venue-smart-camera-status" />
      <Text fontSize={14} color="$color">
        {t(cameraStatusCopy(camera).hintKey)}
      </Text>
      {camera.last_heartbeat_at ? (
        <Text testID="venue-smart-camera-heartbeat" fontSize={13} color="$muted">
          {t('venueSmartCameras.cameras.detail.lastHeard', {
            vars: { time: formatDateTime(camera.last_heartbeat_at) },
          })}
        </Text>
      ) : null}
      {counts ? (
        <>
          <Text testID="venue-smart-camera-counter" fontSize={14} color="$color">
            {t(
              camera.counter_device_id
                ? 'venueSmartCameras.cameras.detail.counted'
                : 'venueSmartCameras.cameras.detail.notCounted',
            )}
          </Text>
          <YStack gap={8}>
            <DuncitButton
              testID="venue-smart-camera-pause"
              label={t(
                paused
                  ? 'venueSmartCameras.cameras.detail.resume'
                  : 'venueSmartCameras.cameras.detail.pause',
              )}
              variant={paused ? 'solid' : 'outline'}
              loading={action.busy}
              fullWidth
              onPress={() => void togglePause()}
            />
            {camera.counter_device_id ? (
              <DuncitButton
                testID="venue-smart-camera-release"
                label={t('venueSmartCameras.cameras.detail.release')}
                accessibilityHint={t('venueSmartCameras.cameras.detail.releaseHint')}
                variant="ghost"
                disabled={action.busy}
                fullWidth
                onPress={() => void release()}
              />
            ) : null}
          </YStack>
        </>
      ) : null}
      <ActionError message={action.error} testID="venue-smart-camera-summary-error" />
    </SurfaceCard>
  );
}
