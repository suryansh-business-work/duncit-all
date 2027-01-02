import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { buildLessonSchema, lessonValues, type LessonFormProps, type LessonValues } from './lesson.types';

/** What AI should do next time, and where (RHF + Zod). */
export default function LessonForm({ formId, lesson, workflows, onSubmit }: Readonly<LessonFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => buildLessonSchema(t), [t]);
  const { control, handleSubmit } = useForm<LessonValues>({ defaultValues: lessonValues(lesson), resolver: zodResolver(schema) });
  const options = [{ value: '', label: t('workflows.common.everyWorkflow') }, ...workflows.map((workflow) => ({ value: workflow.id, label: workflow.name }))];
  return (
    <Stack component="form" id={formId} noValidate onSubmit={handleSubmit(onSubmit)} spacing={1} sx={{ pt: 1 }} data-testid="workflow-lesson-form">
      <RhfTextField control={control} name="text" label={t('workflows.decisions.lessonText')} multiline minRows={3} />
      <RhfSelect control={control} name="workflow_id" label={t('workflows.decisions.lessonWorkflow')} options={options} />
      <RhfSwitch control={control} name="active" label={t('workflows.decisions.lessonActive')} hint={t('workflows.decisions.lessonActiveHint')} />
    </Stack>
  );
}
