import { useId } from 'react';
import { useMutation } from '@apollo/client/react';
import { Alert, Dialog, DialogContent, DialogTitle } from '@mui/material';
import { VENUE_SMART_FLAGS, type VenueSmartFlagKey } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import { useSmartHost } from '../common/host';
import { useSmartAction } from '../common/useSmartAction';
import { webKindOptions, webPurposeOptions } from './cameraCopy';
import { WEB_SAVE_CAMERA } from './cameras.documents';
import { AddCameraForm, CAMERA_INPUT_DEFAULTS, toVenueCameraInput, type AddCameraValues } from './forms/add-camera';

interface Props {
  venueId: string;
  isOn: (flag: VenueSmartFlagKey) => boolean;
  onClose: () => void;
}

/** "Add a camera" in three plain steps; saving opens the new camera to draw its line or mark its tables. */
export default function AddCameraDialog({ venueId, isOn, onClose }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const titleId = useId();
  const { onNavigate } = useSmartHost();
  const [save] = useMutation(WEB_SAVE_CAMERA);
  const action = useSmartAction(t, 'venueSmartCameras.common.saveFailed', 'saveCamera');
  const submit = async (values: AddCameraValues) => {
    const input = toVenueCameraInput(values, venueId, CAMERA_INPUT_DEFAULTS);
    const saved = await action.run(() => save({ variables: { input } }));
    const id = saved?.data?.saveVenueCameraSource.id;
    if (id) onNavigate({ to: 'camera', id });
  };
  return (
    <Dialog open onClose={action.busy ? undefined : onClose} fullWidth maxWidth="sm" aria-labelledby={titleId} data-testid="add-camera">
      <DialogTitle id={titleId}>{t('venueSmartCameras.cameras.add.title')}</DialogTitle>
      <DialogContent>
        <AddCameraForm
          venueId={venueId}
          devicesOn={isOn(VENUE_SMART_FLAGS.DEVICES)}
          kinds={webKindOptions(t, isOn)}
          purposes={webPurposeOptions(t, isOn)}
          busy={action.busy}
          onSubmit={submit}
          onCancel={onClose}
        />
        {action.error ? (
          <Alert severity="error" role="alert" sx={{ mt: 2 }} data-testid="add-camera-error">
            {action.error}
          </Alert>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
