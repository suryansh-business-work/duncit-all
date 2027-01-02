import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack, Typography } from '@mui/material';
import type { VenueCameraKind, VenueCameraPurpose } from '@duncit/gql-types';
import { DuncitButton } from '@duncit/buttons';
import { useFloorCopy } from '../../../common/copy';
import NetworkFields from '../../NetworkFields';
import DialogFooter from '../DialogFooter';
import { makeVenueCameraAddressSchema, venueCameraAddressDefaults, type CameraAddressCamera, type CameraAddressValues } from './camera-address.types';

interface Props {
  camera: CameraAddressCamera;
  busy: boolean;
  onSubmit: (values: CameraAddressValues) => Promise<void>;
  /** In a dialog: the form ends with Cancel and Save instead of its own button. */
  onCancel?: () => void;
}

/** A network camera that moved or got a new address: its address fields, opened on the saved address. */
export default function CameraAddressForm({ camera, busy, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const schema = useMemo(() => makeVenueCameraAddressSchema<VenueCameraKind, VenueCameraPurpose>(t), [t]);
  const { control, handleSubmit, setValue } = useForm<CameraAddressValues>({ resolver: zodResolver(schema), defaultValues: venueCameraAddressDefaults(camera) });
  return (
    <Stack spacing={1} component="form" onSubmit={handleSubmit(onSubmit)} noValidate data-testid="camera-address-form">
      <Typography variant="body2" color="text.secondary">
        {t('venueSmartCameras.cameras.detail.changeAddressHint')}
      </Typography>
      <NetworkFields control={control} setValue={setValue} kind={camera.kind} />
      {onCancel ? (
        <DialogFooter busy={busy} onCancel={onCancel} testId="camera-address-save" />
      ) : (
        <DuncitButton type="submit" variant="outlined" disabled={busy} sx={{ alignSelf: 'flex-start' }} data-testid="camera-address-save">
          {t('venueSmartCameras.cameras.detail.changeAddress')}
        </DuncitButton>
      )}
    </Stack>
  );
}
