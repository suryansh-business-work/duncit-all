import { useTranslation } from '@duncit/shell';
import { QueryGuard } from '@duncit/ui';
import { CREATE_LESSON, UPDATE_LESSON } from '../../graphql/operations';
import FormDialog from '../../lib/FormDialog';
import type { Lesson } from '../../lib/types';
import { useAction } from '../../lib/useAction';
import { useWorkflowChoices } from '../../lib/useWorkflowChoices';
import LessonForm, { lessonInput, type LessonValues } from './lesson-form';

interface Props {
  lesson: Lesson | null;
  onClose: () => void;
  onSaved: () => void;
}

const FORM_ID = 'workflow-lesson-form';

/** A new lesson, or one to change. */
export default function LessonDialog({ lesson, onClose, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const { act, busy } = useAction();
  const { choices, loading, error } = useWorkflowChoices(lesson ? { id: lesson.workflow_id, name: lesson.workflow_name } : null);
  const save = async (values: LessonValues) => {
    const input = lessonInput(values, lesson);
    const done = { done: t('workflows.decisions.lessonSaved') };
    const saved = lesson ? await act(UPDATE_LESSON, { id: lesson.id, input }, done) : await act(CREATE_LESSON, { input }, done);
    if (saved) onSaved();
  };
  return (
    <FormDialog title={t(lesson ? 'workflows.decisions.editLesson' : 'workflows.decisions.newLesson')} formId={FORM_ID} submitLabel={t('workflows.common.save')} busy={busy} onClose={onClose}>
      <QueryGuard loading={loading} error={error}>
        <LessonForm formId={FORM_ID} lesson={lesson} workflows={choices} onSubmit={save} />
      </QueryGuard>
    </FormDialog>
  );
}
