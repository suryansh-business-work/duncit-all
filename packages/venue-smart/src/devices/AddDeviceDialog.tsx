import { useId, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Alert, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useFloorCopy } from '../common/copy';
import { useSmartAction } from '../common/useSmartAction';
import { WEB_CREATE_PAIRING_CODE, type PairingCode } from './devices.documents';
import { AddDeviceForm, type AddDeviceValues } from './forms/add-device';
import PairingCodePanel from './PairingCodePanel';

interface Props {
  venueId: string;
  /** Closed: the list reloads, a device may have joined meanwhile. */
  onClose: () => void;
}

/**
 * "Add a device": what the new phone or tablet will do and its name, then the
 * big six-digit code with its countdown and QR. The owner never sees a
 * device's session. New code asks the server for another one for the same job.
 */
export default function AddDeviceDialog({ venueId, onClose }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const titleId = useId();
  const formId = useId();
  const [create] = useMutation(WEB_CREATE_PAIRING_CODE);
  const action = useSmartAction(t, 'venueSmartCameras.common.saveFailed', 'createPairingCode');
  const [asked, setAsked] = useState<AddDeviceValues | null>(null);
  const [pairing, setPairing] = useState<PairingCode | null>(null);
  const getCode = async (values: AddDeviceValues) => {
    const input = { venue_id: venueId, role: values.role, device_name: values.name.trim() };
    const made = await action.run(() => create({ variables: { input } }));
    const code = made?.data?.createVenuePairingCode;
    if (!code) return;
    setAsked(values);
    setPairing(code);
  };
  return (
    <Dialog open onClose={action.busy ? undefined : onClose} fullWidth maxWidth="sm" aria-labelledby={titleId} data-testid="add-device">
      <DialogTitle id={titleId}>{t('venueSmartCameras.devices.add')}</DialogTitle>
      <DialogContent>
        {pairing ? <PairingCodePanel key={pairing.code} pairing={pairing} /> : <AddDeviceForm formId={formId} busy={action.busy} onSubmit={getCode} />}
        {action.error ? (
          <Alert severity="error" role="alert" sx={{ mt: 2 }} data-testid="add-device-error">
            {action.error}
          </Alert>
        ) : null}
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose} disabled={action.busy} data-testid="add-device-close">
          {t(pairing ? 'venueSmartCameras.common.done' : 'venueSmartCameras.common.cancel')}
        </DuncitButton>
        {asked ? (
          <DuncitButton variant="contained" disabled={action.busy} onClick={() => getCode(asked)} data-testid="add-device-submit">
            {t('venueSmartCameras.devices.pair.newCode')}
          </DuncitButton>
        ) : (
          <DuncitButton type="submit" form={formId} variant="contained" disabled={action.busy} data-testid="add-device-submit">
            {t('venueSmartCameras.devices.pair.getCode')}
          </DuncitButton>
        )}
      </DialogActions>
    </Dialog>
  );
}
