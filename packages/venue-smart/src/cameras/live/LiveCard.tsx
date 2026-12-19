import { useState } from 'react';
import { Card, CardContent, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { firstLiveCamera, isVenueNetworkCameraKind } from '@duncit/utils';
import { useFloorCopy } from '../../common/copy';
import type { CameraRow } from '../cameras.documents';
import { LiveCameraProvider } from './LiveCameraProvider';
import { CCTV_ASPECT, PHONE_ASPECT } from './LivePicture';
import LiveStage from './LiveStage';

/** The venue's live view: the picture starts by itself, and one choice moves to another camera. */
export default function LiveCard({ cameras }: Readonly<{ cameras: readonly CameraRow[] }>) {
  const { t } = useFloorCopy();
  const [picked, setPicked] = useState<string | null>(null);
  // A camera deleted since falls back to the first one worth showing.
  const camera = cameras.find((item) => item.id === picked) ?? firstLiveCamera(cameras);
  if (!camera) return null;
  return (
    <Card variant="outlined" data-testid="live-card">
      <CardContent>
        <Stack spacing={1.5}>
          <Typography variant="h6" component="h2">
            {t('venueSmartCameras.live.title')}
          </Typography>
          {cameras.length > 1 ? (
            <TextField select label={t('venueSmartCameras.live.pick')} value={camera.id} onChange={(event) => setPicked(event.target.value)} sx={{ maxWidth: 420 }} data-testid="live-camera">
              {cameras.map((item) => (
                <MenuItem key={item.id} value={item.id}>
                  {item.name}
                </MenuItem>
              ))}
            </TextField>
          ) : null}
          <LiveCameraProvider key={camera.id} cameraId={camera.id}>
            <LiveStage name={camera.name} aspect={isVenueNetworkCameraKind(camera.kind) ? CCTV_ASPECT : PHONE_ASPECT} />
          </LiveCameraProvider>
        </Stack>
      </CardContent>
    </Card>
  );
}
