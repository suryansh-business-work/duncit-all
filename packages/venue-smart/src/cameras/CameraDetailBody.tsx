import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { isVenueNetworkCameraKind, VENUE_CAMERA_REFRESH_MS, VENUE_SMART_FLAGS, type VenueSmartFlagKey } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import LoadState from '../common/LoadState';
import { useReread } from '../common/host';
import CameraManage from './CameraManage';
import CameraSettings from './CameraSettings';
import CameraSummary from './CameraSummary';
import { WEB_CAMERA } from './cameras.documents';
import CountingLineEditor from './CountingLineEditor';
import { LiveCameraProvider } from './live/LiveCameraProvider';
import { CCTV_ASPECT, PHONE_ASPECT } from './live/LivePicture';
import LiveStage from './live/LiveStage';
import ZonesSection from './ZonesSection';

interface Props {
  cameraId: string;
  isOn: (flag: VenueSmartFlagKey) => boolean;
}

/** One camera: its live picture, how it is doing, its one set-up (a door's counting line, or the tables it watches), and the rest behind "More settings". */
export default function CameraDetailBody({ cameraId, isOn }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const reread = useReread();
  const [more, setMore] = useState(false);
  const { data, error, refetch } = useQuery(WEB_CAMERA, { variables: { id: cameraId }, fetchPolicy: 'cache-and-network', pollInterval: VENUE_CAMERA_REFRESH_MS });
  const camera = data?.venueCameraSource;
  return (
    <LoadState loading={!camera} error={camera ? null : error} failedKey="venueSmartCameras.common.loadFailed" onRetry={reread(refetch, 'camera')} testId="camera">
      {camera ? (
        <LiveCameraProvider cameraId={camera.id}>
          <Stack spacing={2.5}>
            <Typography variant="h5" component="h2">
              {camera.name}
            </Typography>
            <LiveStage name={camera.name} aspect={isVenueNetworkCameraKind(camera.kind) ? CCTV_ASPECT : PHONE_ASPECT} />
            <CameraSummary camera={camera} onReload={reread(refetch, 'reloadCamera')} />
            {camera.purpose === 'ENTRY' ? <CountingLineEditor camera={camera} /> : <ZonesSection camera={camera} tablesOn={isOn(VENUE_SMART_FLAGS.TABLES)} />}
            {more ? (
              <>
                <CameraSettings camera={camera} />
                <CameraManage camera={camera} />
              </>
            ) : (
              <DuncitButton onClick={() => setMore(true)} sx={{ alignSelf: 'flex-start' }} data-testid="camera-more">
                {t('venueSmartCameras.cameras.detail.more')}
              </DuncitButton>
            )}
          </Stack>
        </LiveCameraProvider>
      ) : null}
    </LoadState>
  );
}
