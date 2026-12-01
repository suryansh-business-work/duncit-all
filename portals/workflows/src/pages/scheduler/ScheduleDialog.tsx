import { useTranslation } from '@duncit/shell';
import { QueryGuard } from '@duncit/ui';
import { CREATE_SCHEDULE, UPDATE_SCHEDULE } from '../../graphql/operations';
import FormDialog from '../../lib/FormDialog';
import type { Schedule } from '../../lib/types';
import { useAction } from '../../lib/useAction';
import { useWorkflowChoices } from '../../lib/useWorkflowChoices';
import ScheduleForm, { scheduleInput, type ScheduleValues } from './schedule-form';

interface Props {
  schedule: Schedule | null;
  workflowId: string;
  onClose: () => void;
  onSaved: () => void;
}

const FORM_ID = 'workflow-schedule-form';

/** A new schedule, or one to change. */
export default function ScheduleDialog({ schedule, workflowId, onClose, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const { act, busy } = useAction();
  const { choices, loading, error } = useWorkflowChoices(schedule ? { id: schedule.workflow_id, name: schedule.workflow_name } : null);
  const save = async (values: ScheduleValues) => {
    const input = scheduleInput(values);
    const done = { done: t('workflows.schedule.saved') };
    const saved = schedule ? await act(UPDATE_SCHEDULE, { id: schedule.id, input }, done) : await act(CREATE_SCHEDULE, { input }, done);
    if (saved) onSaved();
  };
  return (
    <FormDialog title={t(schedule ? 'workflows.schedule.edit' : 'workflows.schedule.new')} formId={FORM_ID} submitLabel={t('workflows.common.save')} busy={busy} onClose={onClose}>
      <QueryGuard loading={loading} error={error}>
        <ScheduleForm formId={FORM_ID} schedule={schedule} workflowId={choices.some((row) => row.id === workflowId) ? workflowId : ''} workflows={choices} onSubmit={save} />
      </QueryGuard>
    </FormDialog>
  );
}
