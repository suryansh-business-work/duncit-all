import { useMutation } from '@apollo/client/react';
import { Alert, Card, CardContent, Stack } from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlineOutlined';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { isVenueNetworkCameraKind } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import { useSmartHost } from '../common/host';
import { useIsPhone } from '../common/phone';
import CameraRows from './CameraRows';
import { WEB_DELETE_CAMERA, type CameraDetail } from './cameras.documents';
import { CameraAddressForm, type CameraAddressValues } from './forms/camera-address';
import { CameraNameForm } from './forms/camera-name';
import { useCameraSave } from './useCameraSave';

/**
 * Rename the camera or change a network camera's address, or delete it after a
 * confirmation; its counts stay in the reports. At phone width the two changes
 * are rows that open a dialog, as in the app; a wider screen has the fields in place.
 */
export default function CameraManage({ camera }: Readonly<{ camera: CameraDetail }>) {
  const { t } = useFloorCopy();
  const { onNavigate } = useSmartHost();
  const confirm = useConfirm();
  const phone = useIsPhone();
  const [remove] = useMutation(WEB_DELETE_CAMERA);
  const { action, rename, readdress } = useCameraSave(camera);
  // The in-place fields stay open whatever the answer; a refusal shows below them.
  const saveName = async (values: { name: string }) => {
    await rename(values);
  };
  const saveAddress = async (values: CameraAddressValues) => {
    await readdress(values);
  };
  const askDelete = async () => {
    const ok = await confirm({
      title: t('venueSmartCameras.cameras.detail.deleteTitle', { vars: { name: camera.name } }),
      message: t('venueSmartCameras.cameras.detail.deleteBody'),
      confirmLabel: t('venueSmartCameras.cameras.detail.delete'),
      cancelLabel: t('venueSmartCameras.common.cancel'),
      destructive: true,
      outlined: true,
    });
    if (ok && (await action.run(() => remove({ variables: { id: camera.id } })))) onNavigate({ to: 'cameras' });
  };
  const deleteButton = (
    <DuncitButton variant="outlined" color="error" startIcon={<DeleteOutlineIcon />} disabled={action.busy} onClick={askDelete} data-testid="camera-delete">
      {t('venueSmartCameras.cameras.detail.delete')}
    </DuncitButton>
  );
  const failed = action.error ? (
    <Alert severity="error" role="alert" data-testid="camera-manage-error">
      {action.error}
    </Alert>
  ) : null;

  if (phone) {
    return (
      <Stack spacing={1.5} data-testid="camera-manage">
        <CameraRows camera={camera} />
        {deleteButton}
        {failed}
      </Stack>
    );
  }
  return (
    <Card variant="outlined" data-testid="camera-manage">
      <CardContent>
        <Stack spacing={1.5}>
          <CameraNameForm key={camera.name} name={camera.name} busy={action.busy} onSubmit={saveName} />
          {isVenueNetworkCameraKind(camera.kind) ? <CameraAddressForm key={JSON.stringify(camera.network)} camera={camera} busy={action.busy} onSubmit={saveAddress} /> : null}
          {deleteButton}
          {failed}
        </Stack>
      </CardContent>
    </Card>
  );
}
