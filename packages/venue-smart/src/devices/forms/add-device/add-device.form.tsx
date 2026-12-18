import { useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { VENUE_DEVICE_NAME_MAX } from '@duncit/forms/schemas';
import { VENUE_DEVICE_ROLE_COPY } from '@duncit/utils';
import { useFloorCopy } from '../../../common/copy';
import RolePicker from '../../RolePicker';
import { addDeviceDefaults, makeAddDeviceSchema, type AddDeviceValues } from './add-device.types';

interface Props {
  /** The form's id, so the dialog's footer button can submit it. */
  formId: string;
  busy: boolean;
  onSubmit: (values: AddDeviceValues) => Promise<void>;
}

/** What the new phone or tablet will do and its name; an untouched name follows the job. */
export default function AddDeviceForm({ formId, busy, onSubmit }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const schema = useMemo(() => makeAddDeviceSchema(t), [t]);
  const { control, handleSubmit, setValue, getFieldState } = useForm<AddDeviceValues>({ resolver: zodResolver(schema), defaultValues: addDeviceDefaults(t) });
  return (
    <Stack spacing={2} component="form" id={formId} onSubmit={handleSubmit(onSubmit)} noValidate data-testid="add-device-form">
      <Controller
        control={control}
        name="role"
        render={({ field }) => (
          <RolePicker
            value={field.value}
            disabled={busy}
            testId="add-device-role"
            onChange={(role) => {
              field.onChange(role);
              if (!getFieldState('name').isDirty) setValue('name', t(VENUE_DEVICE_ROLE_COPY[role].labelKey));
            }}
          />
        )}
      />
      <RhfTextField
        control={control}
        name="name"
        label={t('venueSmartCameras.devices.form.name')}
        hint={t('venueSmartCameras.devices.form.nameHint')}
        required
        disabled={busy}
        slotProps={{ htmlInput: { maxLength: VENUE_DEVICE_NAME_MAX } }}
      />
    </Stack>
  );
}
