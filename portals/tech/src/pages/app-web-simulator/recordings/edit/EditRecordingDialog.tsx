import { useMutation } from '@apollo/client/react';
import { useTranslation } from '@duncit/app-settings';
import { useSimulatorAction } from '../../shared/useSimulatorAction';
import FormDialog from '../../studio/FormDialog';
import { UPDATE_RECORDING, type RecordingDetail } from '../queries';
import EditFormBody from './edit.form';
import type { EditForm } from './edit.types';

interface Props {
  recording: RecordingDetail;
  onClose: () => void;
  onSaved: () => void;
}

/** Renames a recording, and shares it with everybody who may view recordings. */
export default function EditRecordingDialog({ recording, onClose, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const { busy, run } = useSimulatorAction('SimulatorRecordingEdit');
  const [update] = useMutation(UPDATE_RECORDING);
  const submit = async (input: EditForm) => {
    const result = await run('update', () => update({ variables: { id: recording.id, input } }), t('shell.common.saved'));
    if (!result) return;
    onSaved();
    onClose();
  };
  return (
    <FormDialog title={t('simulatorStudio.recordings.edit')} busy={busy} onClose={onClose}>
      <EditFormBody initial={{ title: recording.title, shared: recording.shared }} busy={busy} onSubmit={submit} onCancel={onClose} />
    </FormDialog>
  );
}
