import { useMutation } from '@apollo/client/react';
import { Alert, Card, CardContent, Stack } from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlineOutlined';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { renamedVenueCameraInput } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import { useSmartHost } from '../common/host';
import { useSmartAction } from '../common/useSmartAction';
import { WEB_DELETE_CAMERA, WEB_SAVE_CAMERA, type CameraDetail } from './cameras.documents';
import { CameraNameForm } from './forms/camera-name';

/** Rename the camera (everything else is sent back as the server holds it), or delete it after a confirmation; its counts stay in the reports. */
export default function CameraManage({ camera }: Readonly<{ camera: CameraDetail }>) {
  const { t } = useFloorCopy();
  const { onNavigate } = useSmartHost();
  const confirm = useConfirm();
  const [save] = useMutation(WEB_SAVE_CAMERA);
  const [remove] = useMutation(WEB_DELETE_CAMERA);
  const action = useSmartAction(t, 'venueSmartCameras.common.saveFailed', 'manageCamera');
  const rename = async ({ name }: { name: string }) => {
    await action.run(() => save({ variables: { input: renamedVenueCameraInput(camera, name.trim()) } }));
  };
  const askDelete = async () => {
    const ok = await confirm({
      title: t('venueSmartCameras.cameras.detail.deleteTitle', { vars: { name: camera.name } }),
      message: t('venueSmartCameras.cameras.detail.deleteBody'),
      confirmLabel: t('venueSmartCameras.cameras.detail.delete'),
      cancelLabel: t('venueSmartCameras.common.cancel'),
      destructive: true,
    });
    if (ok && (await action.run(() => remove({ variables: { id: camera.id } })))) onNavigate({ to: 'cameras' });
  };
  return (
    <Card variant="outlined" data-testid="camera-manage">
      <CardContent>
        <Stack spacing={1.5}>
          <CameraNameForm key={camera.name} name={camera.name} busy={action.busy} onSubmit={rename} />
          <DuncitButton color="error" startIcon={<DeleteOutlineIcon />} disabled={action.busy} onClick={askDelete} sx={{ alignSelf: 'flex-start' }} data-testid="camera-delete">
            {t('venueSmartCameras.cameras.detail.delete')}
          </DuncitButton>
          {action.error ? (
            <Alert severity="error" role="alert" data-testid="camera-manage-error">
              {action.error}
            </Alert>
          ) : null}
        </Stack>
      </CardContent>
    </Card>
  );
}
