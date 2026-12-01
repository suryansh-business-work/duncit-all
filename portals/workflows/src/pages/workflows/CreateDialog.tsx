import { useNavigate } from 'react-router';
import { useTranslation } from '@duncit/shell';
import { CREATE_WORKFLOW } from '../../graphql/operations';
import FormDialog from '../../lib/FormDialog';
import { useAction } from '../../lib/useAction';
import CreateForm, { type CreateValues } from './create-form';

const FORM_ID = 'workflow-create-form';

/** A new, empty workflow. Opens its canvas. */
export default function CreateDialog({ onClose }: Readonly<{ onClose: () => void }>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { act, busy } = useAction();
  const create = async (values: CreateValues) => {
    const data = await act<{ createWorkflow: { id: string } }>(CREATE_WORKFLOW, { input: values });
    if (data) await navigate(`/workflows/${data.createWorkflow.id}`);
  };
  return (
    <FormDialog title={t('workflows.create.title')} formId={FORM_ID} submitLabel={t('workflows.create.submit')} busy={busy} onClose={onClose}>
      <CreateForm formId={FORM_ID} onSubmit={create} />
    </FormDialog>
  );
}
