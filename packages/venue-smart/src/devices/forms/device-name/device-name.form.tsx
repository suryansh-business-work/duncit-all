import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useFloorCopy } from '../../../common/copy';
import { makeVenueDeviceNameSchema, VENUE_DEVICE_NAME_MAX, type VenueDeviceNameValues } from './device-name.types';

interface Props {
  name: string;
  busy: boolean;
  onSubmit: (values: VenueDeviceNameValues) => Promise<void>;
}

/** Rename a paired device. */
export default function DeviceNameForm({ name, busy, onSubmit }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const schema = useMemo(() => makeVenueDeviceNameSchema(t), [t]);
  const { control, handleSubmit } = useForm<VenueDeviceNameValues>({ resolver: zodResolver(schema), defaultValues: { name } });
  return (
    <Stack spacing={1} component="form" onSubmit={handleSubmit(onSubmit)} noValidate data-testid="device-name-form">
      <RhfTextField
        control={control}
        name="name"
        label={t('venueSmartCameras.devices.form.name')}
        required
        disabled={busy}
        slotProps={{ htmlInput: { maxLength: VENUE_DEVICE_NAME_MAX } }}
      />
      <DuncitButton type="submit" variant="outlined" disabled={busy} sx={{ alignSelf: 'flex-start' }} data-testid="device-rename">
        {t('venueSmartCameras.devices.rename')}
      </DuncitButton>
    </Stack>
  );
}
