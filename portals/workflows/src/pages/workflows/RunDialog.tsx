import { useNavigate } from 'react-router';
import { useTranslation } from '@duncit/shell';
import { RUN_WORKFLOW } from '../../graphql/operations';
import FormDialog from '../../lib/FormDialog';
import type { InputField } from '../../lib/types';
import { useAction } from '../../lib/useAction';
import RunForm, { runInputs, type RunValues } from './run-form';

interface Props {
  workflowId: string;
  name: string;
  inputs: readonly InputField[];
  onClose: () => void;
}

const FORM_ID = 'workflow-run-form';

/** Starts a run, for real or as a test, and opens it. */
export default function RunDialog({ workflowId, name, inputs, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { act, busy } = useAction();
  const start = async (values: RunValues) => {
    const input = { workflow_id: workflowId, inputs_json: JSON.stringify(runInputs(inputs, values)), mode: values.test ? 'TEST' : 'LIVE' };
    const data = await act<{ runWorkflow: { id: string } }>(RUN_WORKFLOW, { input }, { done: t('workflows.runDialog.started') });
    if (data) await navigate(`/runs/${data.runWorkflow.id}`);
  };
  return (
    <FormDialog title={t('workflows.runDialog.title', { vars: { name } })} formId={FORM_ID} submitLabel={t('workflows.runDialog.start')} busy={busy} onClose={onClose}>
      <RunForm formId={FORM_ID} inputs={inputs} onSubmit={start} />
    </FormDialog>
  );
}
