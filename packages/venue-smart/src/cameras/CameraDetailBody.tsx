import { useQuery } from '@apollo/client/react';
import { Stack } from '@mui/material';
import { VENUE_SMART_FLAGS, type VenueSmartFlagKey } from '@duncit/utils';
import LoadState from '../common/LoadState';
import { useReread } from '../common/host';
import CameraManage from './CameraManage';
import CameraSettings from './CameraSettings';
import CameraSummary from './CameraSummary';
import { WEB_CAMERA } from './cameras.documents';
import CountingLineEditor from './CountingLineEditor';
import ZonesSection from './ZonesSection';

interface Props {
  cameraId: string;
  isOn: (flag: VenueSmartFlagKey) => boolean;
}

/** One camera: how it is doing, its one set-up (a door's counting line, or the tables it watches), its local AI and rename / delete. */
export default function CameraDetailBody({ cameraId, isOn }: Readonly<Props>) {
  const reread = useReread();
  const { data, error, refetch } = useQuery(WEB_CAMERA, { variables: { id: cameraId }, fetchPolicy: 'cache-and-network' });
  const camera = data?.venueCameraSource;
  return (
    <LoadState loading={!camera} error={camera ? null : error} failedKey="venueSmartCameras.common.loadFailed" onRetry={reread(refetch, 'camera')} testId="camera">
      {camera ? (
        <Stack spacing={2.5}>
          <CameraSummary camera={camera} onReload={reread(refetch, 'reloadCamera')} />
          {camera.purpose === 'ENTRY' ? <CountingLineEditor camera={camera} /> : <ZonesSection camera={camera} tablesOn={isOn(VENUE_SMART_FLAGS.TABLES)} />}
          <CameraSettings camera={camera} />
          <CameraManage camera={camera} />
        </Stack>
      ) : null}
    </LoadState>
  );
}
