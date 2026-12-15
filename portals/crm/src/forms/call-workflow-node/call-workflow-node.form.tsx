import { useEffect, useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack, TextField } from '@mui/material';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import {
  CALL_WORKFLOW_DEFAULT_CALLBACK_HOURS,
  CALL_WORKFLOW_LIMITS,
  callWorkflowNodeData,
  callWorkflowNodeValues,
  makeCallWorkflowNodeSchema,
} from '@duncit/forms/schemas';
import { TEXT_LABEL_KEYS, actionOptions, isNodeField, sourceOptions, type CallWorkflowNodeFormProps, type CallWorkflowNodeValues } from './call-workflow-node.types';

const NO_ISSUES: NonNullable<CallWorkflowNodeFormProps['issues']> = [];

/**
 * One step's settings in the builder's side panel. Every change goes straight
 * to the canvas (there is no Apply to forget); the shared rules check it as it
 * is typed, and problems the save found are shown on the field they name.
 * Only the fields the step type uses are shown.
 */
export default function CallWorkflowNodeForm({ type, settings, issues = NO_ISSUES, onChange }: Readonly<CallWorkflowNodeFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeCallWorkflowNodeSchema(t), [t]);
  const { control, watch, getValues, setError } = useForm<CallWorkflowNodeValues>({
    resolver: zodResolver(schema),
    mode: 'onChange',
    defaultValues: callWorkflowNodeValues(type, settings),
  });

  useEffect(() => {
    const subscription = watch(() => onChange(callWorkflowNodeData(getValues())));
    return () => subscription.unsubscribe();
  }, [watch, getValues, onChange]);

  useEffect(() => {
    for (const issue of issues) if (isNodeField(issue.field)) setError(issue.field, { type: 'server', message: issue.message });
  }, [issues, setError]);

  const action = watch('action');
  const textKey = TEXT_LABEL_KEYS[type];

  return (
    <Stack component="form" spacing={1.5} noValidate onSubmit={(event) => event.preventDefault()} data-testid="call-workflow-node-form">
      {textKey && (
        <RhfTextField
          control={control}
          name="text"
          size="small"
          multiline
          minRows={3}
          required={type !== 'end'}
          label={t(textKey)}
          hint={t('crm.callWorkflow.fields.textHint')}
          slotProps={{ htmlInput: { maxLength: CALL_WORKFLOW_LIMITS.text + 20 } }}
        />
      )}
      {type === 'data' && (
        <RhfSelect control={control} name="source" size="small" required label={t('crm.callWorkflow.fields.source')} options={sourceOptions(t)} />
      )}
      {type === 'action' && (
        <RhfSelect control={control} name="action" size="small" required label={t('crm.callWorkflow.fields.action')} options={actionOptions(t)} />
      )}
      {type === 'action' && action === 'set_lead_stage' && (
        <RhfTextField control={control} name="stage" size="small" required label={t('crm.callWorkflow.fields.stage')} hint={t('crm.callWorkflow.fields.stageHint')} />
      )}
      {type === 'action' && (action === 'schedule_callback' || action === 'add_note') && (
        <RhfTextField control={control} name="note" size="small" multiline minRows={2} label={t('crm.callWorkflow.fields.note')} hint={t('crm.callWorkflow.fields.noteHint')} />
      )}
      {type === 'action' && action === 'schedule_callback' && (
        <Controller
          control={control}
          name="callback_in_hours"
          render={({ field: { ref, value, onChange: change, onBlur }, fieldState }) => (
            <TextField
              type="number"
              size="small"
              fullWidth
              inputRef={ref}
              label={t('crm.callWorkflow.fields.callbackHours')}
              placeholder={String(CALL_WORKFLOW_DEFAULT_CALLBACK_HOURS)}
              value={value ?? ''}
              onChange={(event) => change(event.target.value === '' ? null : Number(event.target.value))}
              onBlur={onBlur}
              error={!!fieldState.error}
              helperText={fieldState.error?.message ?? t('crm.callWorkflow.fields.callbackHint')}
              slotProps={{ htmlInput: { min: 1, max: CALL_WORKFLOW_LIMITS.callbackHours, step: 1 } }}
            />
          )}
        />
      )}
      <RhfTextField control={control} name="label" size="small" label={t('crm.callWorkflow.fields.label')} hint={t('crm.callWorkflow.fields.labelHint')} />
    </Stack>
  );
}
