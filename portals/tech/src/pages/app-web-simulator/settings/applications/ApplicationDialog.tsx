import { useMutation } from '@apollo/client/react';
import { useTranslation } from '@duncit/app-settings';
import { useSimulatorAction } from '../../shared/useSimulatorAction';
import FormDialog from '../forms/FormDialog';
import { ApplicationFormBody, BLANK_APPLICATION, toApplicationForm, toApplicationInput, type ApplicationForm } from './application';
import { CREATE_APPLICATION, UPDATE_APPLICATION, type ApplicationRow } from './queries';

interface Props {
  /** The application being changed; null for a new one. */
  application: ApplicationRow | null;
  onClose: () => void;
  onSaved: () => void;
}

/** One application in a dialog. A refusal keeps the dialog and what was typed. */
export default function ApplicationDialog({ application, onClose, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const { busy, run } = useSimulatorAction('SimulatorApplications');
  const [create] = useMutation(CREATE_APPLICATION);
  const [update] = useMutation(UPDATE_APPLICATION);
  const title = application ? t('simulatorAdmin.applications.editTitle') : t('simulatorAdmin.applications.newTitle');

  const onSubmit = async (values: ApplicationForm) => {
    const input = toApplicationInput(values);
    const saved = await run(
      'saveApplication',
      async () => {
        if (application) return update({ variables: { id: application.id, input } });
        return create({ variables: { input } });
      },
      t('shell.common.saved'),
    );
    if (!saved) return;
    onSaved();
    onClose();
  };

  return (
    <FormDialog title={title} busy={busy} maxWidth="md" onClose={onClose}>
      <ApplicationFormBody initial={application ? toApplicationForm(application) : BLANK_APPLICATION} busy={busy} onSubmit={onSubmit} onCancel={onClose} />
    </FormDialog>
  );
}
