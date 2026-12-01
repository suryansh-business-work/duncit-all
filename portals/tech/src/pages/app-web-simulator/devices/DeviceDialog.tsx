import { useMutation } from '@apollo/client/react';
import { useTranslation } from '@duncit/app-settings';
import FormDialog from '../settings/forms/FormDialog';
import { useSimulatorAction } from '../shared/useSimulatorAction';
import { BLANK_DEVICE, DeviceFormBody, toDeviceForm, toDeviceInput, type DeviceForm } from './device';
import { CREATE_DEVICE, UPDATE_DEVICE, type DeviceRow } from './queries';

interface Props {
  /** The device being changed; null for a new one. */
  device: DeviceRow | null;
  onClose: () => void;
  onSaved: () => void;
}

/** One device in a dialog. A refusal keeps the dialog and what was typed. */
export default function DeviceDialog({ device, onClose, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const { busy, run } = useSimulatorAction('SimulatorDevices');
  const [create] = useMutation(CREATE_DEVICE);
  const [update] = useMutation(UPDATE_DEVICE);

  const save = async (values: DeviceForm) => {
    const input = toDeviceInput(values);
    const saved = await run(
      'saveDevice',
      async () => {
        if (device) return update({ variables: { id: device.id, input } });
        return create({ variables: { input } });
      },
      t('shell.common.saved'),
    );
    if (!saved) return;
    onSaved();
    onClose();
  };

  return (
    <FormDialog title={device ? t('simulatorAdmin.devices.editTitle') : t('simulatorAdmin.devices.newTitle')} busy={busy} maxWidth="md" onClose={onClose}>
      <DeviceFormBody initial={device ? toDeviceForm(device) : BLANK_DEVICE} busy={busy} onSubmit={save} onCancel={onClose} />
    </FormDialog>
  );
}
