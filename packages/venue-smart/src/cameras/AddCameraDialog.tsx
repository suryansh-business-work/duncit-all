import { useId } from 'react';
import { Alert, Dialog, DialogContent, DialogTitle } from '@mui/material';
import { VENUE_SMART_FLAGS, type VenueSmartFlagKey } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import { useSmartHost } from '../common/host';
import { webKindOptions, webPurposeOptions } from './cameraCopy';
import ChannelResults from './ChannelResults';
import { AddCameraForm } from './forms/add-camera';
import { useAddCameras } from './useAddCameras';

interface Props {
  venueId: string;
  isOn: (flag: VenueSmartFlagKey) => boolean;
  onClose: () => void;
  /** Several recorder channels were added, and the dialog stays on the list behind it. */
  onAdded: () => void;
}

/** "Add a camera" in three plain steps; saving, or the other phone scanning its QR, opens the new camera to draw its line or mark its tables. Several recorder channels show how each went. */
export default function AddCameraDialog({ venueId, isOn, onClose, onAdded }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const titleId = useId();
  const { onNavigate } = useSmartHost();
  const open = (id: string) => onNavigate({ to: 'camera', id });
  const { add, tried, busy, error } = useAddCameras(t, venueId, open);
  const close = () => {
    if (tried) onAdded();
    onClose();
  };
  return (
    <Dialog open onClose={busy ? undefined : close} fullWidth maxWidth="sm" aria-labelledby={titleId} data-testid="add-camera">
      <DialogTitle id={titleId}>{t('venueSmartCameras.cameras.add.title')}</DialogTitle>
      <DialogContent>
        {tried ? (
          <ChannelResults results={tried.results} busy={busy} error={error} onRetry={() => add(tried.values)} onDone={close} />
        ) : (
          <AddCameraForm
            venueId={venueId}
            devicesOn={isOn(VENUE_SMART_FLAGS.DEVICES)}
            kinds={webKindOptions(t, isOn)}
            purposes={webPurposeOptions(t, isOn)}
            busy={busy}
            onSubmit={add}
            onJoined={open}
            onCancel={onClose}
          />
        )}
        {error && !tried ? (
          <Alert severity="error" role="alert" sx={{ mt: 2 }} data-testid="add-camera-error">
            {error}
          </Alert>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
