import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useFloorCopy } from '../../../common/copy';
import DialogFooter from '../DialogFooter';
import { makeVenueCameraNameSchema, VENUE_CAMERA_TEXT_MAX, type VenueCameraNameValues } from './camera-name.types';

interface Props {
  name: string;
  busy: boolean;
  onSubmit: (values: VenueCameraNameValues) => Promise<void>;
  /** In a dialog: the form ends with Cancel and Save instead of its own button. */
  onCancel?: () => void;
}

/** Rename a camera. */
export default function CameraNameForm({ name, busy, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const schema = useMemo(() => makeVenueCameraNameSchema(t), [t]);
  const { control, handleSubmit } = useForm<VenueCameraNameValues>({ resolver: zodResolver(schema), defaultValues: { name } });
  return (
    <Stack direction={{ xs: 'column', sm: onCancel ? 'column' : 'row' }} spacing={1} sx={{ alignItems: { sm: onCancel ? 'stretch' : 'flex-start' } }} component="form" onSubmit={handleSubmit(onSubmit)} noValidate data-testid="camera-name-form">
      <RhfTextField control={control} name="name" label={t('venueSmartCameras.cameras.form.name')} required disabled={busy} slotProps={{ htmlInput: { maxLength: VENUE_CAMERA_TEXT_MAX } }} />
      {onCancel ? (
        <DialogFooter busy={busy} onCancel={onCancel} testId="camera-rename" />
      ) : (
        <DuncitButton type="submit" variant="outlined" disabled={busy} sx={{ flexShrink: 0, mt: { sm: 1 } }} data-testid="camera-rename">
          {t('venueSmartCameras.cameras.detail.rename')}
        </DuncitButton>
      )}
    </Stack>
  );
}
