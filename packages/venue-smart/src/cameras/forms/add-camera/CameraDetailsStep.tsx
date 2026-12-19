import { Controller, type Control, type UseFormSetValue } from 'react-hook-form';
import { Stack } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { isVenueNetworkCameraKind } from '@duncit/utils';
import { useFloorCopy } from '../../../common/copy';
import DevicePicker from '../../DevicePicker';
import NetworkFields from '../../NetworkFields';
import { VENUE_CAMERA_TEXT_MAX, type AddCameraValues } from './add-camera.types';

interface Props {
  control: Control<AddCameraValues>;
  setValue: UseFormSetValue<AddCameraValues>;
  venueId: string;
  devicesOn: boolean;
  kind: AddCameraValues['kind'];
  purpose: AddCameraValues['purpose'];
}

/** The last step for a camera that is no other phone: its name, door, device and address. */
export default function CameraDetailsStep({ control, setValue, venueId, devicesOn, kind, purpose }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const network = isVenueNetworkCameraKind(kind);
  return (
    <Stack spacing={1}>
      <RhfTextField control={control} name="name" label={t('venueSmartCameras.cameras.form.name')} hint={t('venueSmartCameras.cameras.form.nameHint')} required slotProps={{ htmlInput: { maxLength: VENUE_CAMERA_TEXT_MAX } }} />
      {purpose === 'ENTRY' ? (
        <RhfTextField control={control} name="door" label={t('venueSmartCameras.cameras.form.door')} hint={t('venueSmartCameras.cameras.form.doorHint')} slotProps={{ htmlInput: { maxLength: VENUE_CAMERA_TEXT_MAX } }} />
      ) : null}
      <Controller
        control={control}
        name="device_id"
        render={({ field, fieldState }) => (
          <DevicePicker
            venueId={venueId}
            devicesOn={devicesOn}
            labelKey={network ? 'venueSmartCameras.cameras.form.runsOn' : 'venueSmartCameras.cameras.form.filmsWith'}
            value={field.value}
            onChange={field.onChange}
            error={fieldState.error?.message}
          />
        )}
      />
      {network ? <NetworkFields control={control} setValue={setValue} kind={kind} adding /> : null}
    </Stack>
  );
}
