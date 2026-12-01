import { useTranslation } from '@duncit/shell';
import { UPDATE_WORKFLOW } from '../../../graphql/operations';
import type { Workflow } from '../../../lib/types';
import { useAction } from '../../../lib/useAction';
import DetailsForm from './details.form';
import { detailsInput, type DetailsValues } from './details.types';

interface Props {
  workflow: Workflow;
  onSaved: (workflow: Workflow) => void;
}

export default function WorkflowDetails({ workflow, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const { act, busy } = useAction();
  const save = async (values: DetailsValues) => {
    const data = await act<{ updateWorkflow: Workflow }>(UPDATE_WORKFLOW, { id: workflow.id, input: detailsInput(values) }, { done: t('workflows.common.saved') });
    if (data) onSaved(data.updateWorkflow);
  };
  return <DetailsForm workflow={workflow} busy={busy} onSubmit={save} />;
}
