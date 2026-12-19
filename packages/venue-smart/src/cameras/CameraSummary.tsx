import { useMutation } from '@apollo/client/react';
import { Alert, Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { venueCameraKindLabelKey, venueCameraPurposeLabelKey, venueCameraShownStatus, VENUE_CAMERA_STATUS_COPY } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import { useSmartAction } from '../common/useSmartAction';
import { CAMERA_STATUS_TONE } from './cameraCopy';
import { WEB_RELEASE_COUNTER, WEB_SET_CAMERA_STATUS, type CameraDetail } from './cameras.documents';

/**
 * A camera at a glance: what it is, how it is doing and since when, whether a
 * phone counts it, and pause or resume counting, or free the counter so
 * another phone can take over. A camera still waiting for its line or boxes
 * only says that.
 */
export default function CameraSummary({ camera, onReload }: Readonly<{ camera: CameraDetail; onReload: () => void }>) {
  const { t } = useFloorCopy();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const [setStatus] = useMutation(WEB_SET_CAMERA_STATUS);
  const [release] = useMutation(WEB_RELEASE_COUNTER);
  const action = useSmartAction(t, 'venueSmartCameras.common.saveFailed', 'cameraStatus');
  const paused = camera.status === 'PAUSED';
  const shown = venueCameraShownStatus(camera);
  const copy = VENUE_CAMERA_STATUS_COPY[shown];
  // Nothing is counted before the set-up, so there is nothing to pause either.
  const counts = shown !== 'SETUP';
  const freeCounter = async () => {
    if (await action.run(() => release({ variables: { id: camera.id } }))) onReload();
  };
  return (
    <Card variant="outlined" data-testid="camera-summary">
      <CardContent>
        <Stack spacing={1}>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {`${t(venueCameraPurposeLabelKey(camera.purpose))} · ${t(venueCameraKindLabelKey(camera.kind))}`}
          </Typography>
          <Chip color={CAMERA_STATUS_TONE[shown]} label={t(copy.labelKey)} sx={{ alignSelf: 'flex-start' }} data-testid="camera-status" />
          <Typography variant="body2">{t(copy.hintKey)}</Typography>
          {camera.last_heartbeat_at ? (
            <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="camera-heartbeat">
              {t('venueSmartCameras.cameras.detail.lastHeard', { vars: { time: formatDateTime(camera.last_heartbeat_at) } })}
            </Typography>
          ) : null}
          {counts ? (
            <>
              <Typography variant="body2" data-testid="camera-counter">
                {t(camera.counter_device_id ? 'venueSmartCameras.cameras.detail.counted' : 'venueSmartCameras.cameras.detail.notCounted')}
              </Typography>
              <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
                <DuncitButton
                  variant={paused ? 'contained' : 'outlined'}
                  disabled={action.busy}
                  onClick={() => action.run(() => setStatus({ variables: { id: camera.id, status: paused ? 'ONLINE' : 'PAUSED' } }))}
                  data-testid="camera-pause"
                >
                  {t(paused ? 'venueSmartCameras.cameras.detail.resume' : 'venueSmartCameras.cameras.detail.pause')}
                </DuncitButton>
                {camera.counter_device_id ? (
                  <DuncitButton disabled={action.busy} title={t('venueSmartCameras.cameras.detail.releaseHint')} onClick={freeCounter} data-testid="camera-release">
                    {t('venueSmartCameras.cameras.detail.release')}
                  </DuncitButton>
                ) : null}
              </Stack>
            </>
          ) : null}
          {action.error ? (
            <Alert severity="error" role="alert" data-testid="camera-summary-error">
              {action.error}
            </Alert>
          ) : null}
        </Stack>
      </CardContent>
    </Card>
  );
}
