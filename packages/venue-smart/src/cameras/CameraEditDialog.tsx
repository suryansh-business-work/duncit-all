import { useId } from 'react';
import { Alert, Dialog, DialogContent, DialogTitle, Stack } from '@mui/material';
import { useFloorCopy } from '../common/copy';
import type { CameraDetail } from './cameras.documents';
import { CameraAddressForm, type CameraAddressValues } from './forms/camera-address';
import { CameraNameForm } from './forms/camera-name';
import { useCameraSave } from './useCameraSave';

export type CameraEdit = 'rename' | 'address';

interface Props {
  camera: CameraDetail;
  edit: CameraEdit;
  onClose: () => void;
}

/** Rename, or the new address, in a dialog: it closes once saved and stays open with the reason when refused. */
export default function CameraEditDialog({ camera, edit, onClose }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const titleId = useId();
  const { action, rename, readdress } = useCameraSave(camera);
  const saveName = async (values: { name: string }) => {
    if (await rename(values)) onClose();
  };
  const saveAddress = async (values: CameraAddressValues) => {
    if (await readdress(values)) onClose();
  };
  return (
    <Dialog open onClose={action.busy ? undefined : onClose} fullWidth maxWidth="xs" aria-labelledby={titleId} data-testid="camera-edit-dialog">
      <DialogTitle id={titleId}>{t(edit === 'rename' ? 'venueSmartCameras.cameras.detail.rename' : 'venueSmartCameras.cameras.detail.changeAddress')}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {action.error ? (
            <Alert severity="error" role="alert" data-testid="camera-edit-error">
              {action.error}
            </Alert>
          ) : null}
          {edit === 'rename' ? (
            <CameraNameForm name={camera.name} busy={action.busy} onSubmit={saveName} onCancel={onClose} />
          ) : (
            <CameraAddressForm camera={camera} busy={action.busy} onSubmit={saveAddress} onCancel={onClose} />
          )}
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
