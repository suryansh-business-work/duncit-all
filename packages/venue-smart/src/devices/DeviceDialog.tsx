import { useId } from 'react';
import { useMutation } from '@apollo/client/react';
import { Alert, Dialog, DialogActions, DialogContent, DialogTitle, Stack } from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import type { VenueDeviceRole } from '@duncit/gql-types';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { fireAndForget } from '@duncit/logs';
import { useFloorCopy } from '../common/copy';
import { useSmartHost } from '../common/host';
import { useSmartAction } from '../common/useSmartAction';
import { WEB_RENAME_DEVICE, WEB_REVOKE_DEVICE, WEB_SET_DEVICE_ROLE, type SmartDevice } from './devices.documents';
import { DeviceNameForm } from './forms/device-name';
import RolePicker from './RolePicker';

interface Props {
  device: SmartDevice;
  onClose: () => void;
  /** Something changed on the server: the list reloads. */
  onChanged: () => void;
}

/** One device's options: rename it, change what it does (it takes effect on its next call), or remove it for good after a confirmation. */
export default function DeviceDialog({ device, onClose, onChanged }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const { logger } = useSmartHost();
  const titleId = useId();
  const confirm = useConfirm();
  const [rename] = useMutation(WEB_RENAME_DEVICE);
  const [setRole] = useMutation(WEB_SET_DEVICE_ROLE);
  const [revoke] = useMutation(WEB_REVOKE_DEVICE);
  const action = useSmartAction(t, 'venueSmartCameras.common.saveFailed', 'manageDevice');
  const vars = { device_id: device.id };
  const done = (result: unknown) => {
    if (result === null) return;
    onChanged();
    onClose();
  };
  const changeRole = async (role: VenueDeviceRole) => done(await action.run(() => setRole({ variables: { ...vars, role } })));
  const remove = async () => {
    const ok = await confirm({
      title: t('venueSmartCameras.devices.removeTitle', { vars: { name: device.name } }),
      message: t('venueSmartCameras.devices.removeBody'),
      confirmLabel: t('venueSmartCameras.devices.remove'),
      cancelLabel: t('venueSmartCameras.common.cancel'),
      destructive: true,
    });
    if (ok) done(await action.run(() => revoke({ variables: vars })));
  };
  return (
    <Dialog open onClose={action.busy ? undefined : onClose} fullWidth maxWidth="sm" aria-labelledby={titleId} data-testid="device-dialog">
      <DialogTitle id={titleId}>{device.name}</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <DeviceNameForm
            name={device.name}
            busy={action.busy}
            onSubmit={async ({ name }) => done(await action.run(() => rename({ variables: { ...vars, name: name.trim() } })))}
          />
          <RolePicker value={device.role} disabled={action.busy} onChange={(role) => fireAndForget(changeRole(role), logger, 'venue-smart', 'manageDevice')} testId="device-role" />
          {action.error ? (
            <Alert severity="error" role="alert" data-testid="device-error">
              {action.error}
            </Alert>
          ) : null}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ justifyContent: 'space-between' }}>
        <DuncitButton
          variant="outlined"
          color="error"
          startIcon={<DeleteOutlineIcon />}
          disabled={action.busy}
          onClick={remove}
          data-testid="device-remove"
        >
          {t('venueSmartCameras.devices.remove')}
        </DuncitButton>
        <DuncitButton onClick={onClose} disabled={action.busy} data-testid="device-close">
          {t('venueSmartCameras.common.close')}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
