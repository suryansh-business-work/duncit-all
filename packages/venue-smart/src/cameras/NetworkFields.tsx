import type { Control } from 'react-hook-form';
import { Alert, Stack } from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import type { VenueCameraKind } from '@duncit/gql-types';
import { RhfTextField } from '@duncit/forms';
import { useFloorCopy } from '../common/copy';
import type { AddCameraValues } from './forms/add-camera/add-camera.types';

/**
 * Where a network camera is on the venue's network: its address, port, stream
 * path and, for a recorder, its channel. There is no username or password
 * field: those are typed on the phone that runs the camera and never leave it.
 */
export default function NetworkFields({ control, kind }: Readonly<{ control: Control<AddCameraValues>; kind: VenueCameraKind }>) {
  const { t } = useFloorCopy();
  return (
    <Stack spacing={1} data-testid="camera-network">
      <RhfTextField control={control} name="host" label={t('venueSmartCameras.cameras.form.host')} hint={t('venueSmartCameras.cameras.form.hostHint')} required />
      <RhfTextField
        control={control}
        name="port"
        label={t('venueSmartCameras.cameras.form.port')}
        hint={t('venueSmartCameras.cameras.form.portHint')}
        slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 5 } }}
      />
      <RhfTextField control={control} name="path" label={t('venueSmartCameras.cameras.form.path')} hint={t('venueSmartCameras.cameras.form.pathHint')} />
      {kind === 'NVR_CHANNEL' ? (
        <RhfTextField control={control} name="channel" label={t('venueSmartCameras.cameras.form.channel')} required slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 3 } }} />
      ) : null}
      <Alert severity="info" icon={<LockOutlinedIcon />} data-testid="camera-password-stays">
        {t('venueSmartCameras.cameras.form.passwordStays')}
      </Alert>
    </Stack>
  );
}
