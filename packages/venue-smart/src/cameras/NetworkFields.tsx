import type { Control, UseFormSetValue } from 'react-hook-form';
import { Alert, Stack } from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import type { VenueCameraKind } from '@duncit/gql-types';
import { RhfTextField } from '@duncit/forms';
import { useFloorCopy } from '../common/copy';
import type { AddCameraValues } from './forms/add-camera/add-camera.types';
import StreamChoice from './StreamChoice';

interface Props {
  control: Control<AddCameraValues>;
  setValue: UseFormSetValue<AddCameraValues>;
  kind: VenueCameraKind;
  /** Adding, when several channels of a recorder can be typed at once. */
  adding?: boolean;
}

/**
 * Where a network camera is on the venue's network: its address, port, stream
 * (by maker, or its path) and, for a recorder, its channel. There is no
 * username or password field: those are typed on the phone that runs the
 * camera and never leave it.
 */
export default function NetworkFields({ control, setValue, kind, adding = false }: Readonly<Props>) {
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
      {kind === 'NVR_CHANNEL' ? (
        <RhfTextField
          control={control}
          name="channel"
          label={t(adding ? 'venueSmartCameras.cameras.form.channels' : 'venueSmartCameras.cameras.form.channel')}
          hint={adding ? t('venueSmartCameras.cameras.form.channelsHint') : undefined}
          required
          slotProps={{ htmlInput: adding ? {} : { inputMode: 'numeric', maxLength: 3 } }}
        />
      ) : null}
      <StreamChoice control={control} setValue={setValue} kind={kind} />
      <RhfTextField control={control} name="path" label={t('venueSmartCameras.cameras.form.path')} hint={t('venueSmartCameras.cameras.form.pathHint')} />
      <Alert severity="info" icon={<LockOutlinedIcon />} data-testid="camera-password-stays">
        {t('venueSmartCameras.cameras.form.passwordStays')}
      </Alert>
    </Stack>
  );
}
