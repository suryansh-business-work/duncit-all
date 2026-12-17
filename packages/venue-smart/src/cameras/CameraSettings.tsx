import { useMutation } from '@apollo/client/react';
import { Alert, Card, CardContent, FormControlLabel, MenuItem, Stack, Switch, TextField, Typography } from '@mui/material';
import type { VenueCameraSettingsInput } from '@duncit/gql-types';
import { fireAndForget } from '@duncit/logs';
import { VENUE_CAMERA_SPEEDS, VENUE_CAMERA_SWITCHES } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import { useSmartHost } from '../common/host';
import { useSmartAction } from '../common/useSmartAction';
import { WEB_SET_CAMERA_SETTINGS, type CameraDetail } from './cameras.documents';

/**
 * How the camera's AI runs on its phone, with the server's defaults: how often
 * it looks, and four switches in plain words. Each change saves at once; the
 * AI itself never runs on Duncit's servers.
 */
export default function CameraSettings({ camera }: Readonly<{ camera: CameraDetail }>) {
  const { t } = useFloorCopy();
  const { logger } = useSmartHost();
  const [send] = useMutation(WEB_SET_CAMERA_SETTINGS);
  const action = useSmartAction(t, 'venueSmartCameras.common.saveFailed', 'cameraSettings');
  const { fps, save_clips, microphone, auto_reconnect, sync_counts_only } = camera.settings;
  const current: VenueCameraSettingsInput = { fps, save_clips, microphone, auto_reconnect, sync_counts_only };
  const save = (change: Partial<VenueCameraSettingsInput>) => action.run(() => send({ variables: { id: camera.id, settings: { ...current, ...change } } }));
  return (
    <Card variant="outlined" data-testid="camera-settings">
      <CardContent>
        <Stack spacing={1.5}>
          <Typography variant="h6" component="h2">
            {t('venueSmartCameras.cameras.settings.title')}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('venueSmartCameras.cameras.settings.hint')}
          </Typography>
          <TextField
            select
            label={t('venueSmartCameras.cameras.settings.speed')}
            value={String(fps)}
            disabled={action.busy}
            onChange={(event) => fireAndForget(save({ fps: Number(event.target.value) }), logger, 'venue-smart', 'cameraSettings')}
            sx={{ maxWidth: 320 }}
            data-testid="camera-speed"
          >
            {VENUE_CAMERA_SPEEDS.map((speed) => (
              <MenuItem key={speed.fps} value={String(speed.fps)}>
                {t(speed.labelKey)}
              </MenuItem>
            ))}
          </TextField>
          {VENUE_CAMERA_SWITCHES.map((item) => (
            <FormControlLabel
              key={item.key}
              control={<Switch checked={camera.settings[item.key]} disabled={action.busy} onChange={(event) => fireAndForget(save({ [item.key]: event.target.checked }), logger, 'venue-smart', 'cameraSettings')} />}
              label={
                <Stack>
                  <Typography>{t(item.labelKey)}</Typography>
                  <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                    {t(item.hintKey)}
                  </Typography>
                </Stack>
              }
              data-testid={`camera-setting-${item.key}`}
            />
          ))}
          {action.error ? (
            <Alert severity="error" role="alert" data-testid="camera-settings-error">
              {action.error}
            </Alert>
          ) : null}
        </Stack>
      </CardContent>
    </Card>
  );
}
