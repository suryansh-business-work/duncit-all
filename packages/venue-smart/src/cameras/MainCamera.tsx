import { useMutation } from '@apollo/client/react';
import { Alert } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { mainVenueCameraInput } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import { useSmartAction } from '../common/useSmartAction';
import { WEB_SAVE_CAMERA, type CameraDetail } from './cameras.documents';

/** Whether a door's visitor numbers come from this camera, and the one button that makes it so. */
export default function MainCamera({ camera }: Readonly<{ camera: CameraDetail }>) {
  const { t } = useFloorCopy();
  const [save] = useMutation(WEB_SAVE_CAMERA);
  const action = useSmartAction(t, 'venueSmartCameras.common.saveFailed', 'mainCamera');
  const makeMain = () => action.run(() => save({ variables: { input: mainVenueCameraInput(camera) } }));
  const vars = { vars: { door: camera.area || camera.name } };
  if (camera.is_primary) {
    return (
      <Alert severity="success" role="status" data-testid="camera-main">
        {t('venueSmartCameras.cameras.line.main', vars)}
      </Alert>
    );
  }
  return (
    <>
      <Alert
        severity="info"
        role="status"
        data-testid="camera-main"
        action={
          <DuncitButton color="inherit" size="small" disabled={action.busy} onClick={makeMain} data-testid="camera-make-main">
            {t('venueSmartCameras.cameras.line.makeMain')}
          </DuncitButton>
        }
      >
        {t('venueSmartCameras.cameras.line.notMain', vars)}
      </Alert>
      {action.error ? (
        <Alert severity="error" role="alert" data-testid="camera-main-error">
          {action.error}
        </Alert>
      ) : null}
    </>
  );
}
