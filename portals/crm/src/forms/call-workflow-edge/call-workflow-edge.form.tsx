import { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { CALL_WORKFLOW_LIMITS, makeCallWorkflowEdgeSchema } from '@duncit/forms/schemas';
import type { CallWorkflowEdgeFormProps, CallWorkflowEdgeValues } from './call-workflow-edge.types';

/**
 * One arrow's condition — when the AI takes it, in plain words — in the
 * builder's side panel. Changes go straight to the canvas; a problem the save
 * found is shown on the field.
 */
export default function CallWorkflowEdgeForm({ condition, issue, onChange }: Readonly<CallWorkflowEdgeFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeCallWorkflowEdgeSchema(t), [t]);
  const { control, watch, getValues, setError } = useForm<CallWorkflowEdgeValues>({
    resolver: zodResolver(schema),
    mode: 'onChange',
    defaultValues: { condition },
  });

  useEffect(() => {
    const subscription = watch(() => onChange(getValues('condition')));
    return () => subscription.unsubscribe();
  }, [watch, getValues, onChange]);

  useEffect(() => {
    if (issue) setError('condition', { type: 'server', message: issue });
  }, [issue, setError]);

  return (
    <Stack component="form" noValidate onSubmit={(event) => event.preventDefault()} data-testid="call-workflow-edge-form">
      <RhfTextField
        control={control}
        name="condition"
        size="small"
        multiline
        minRows={2}
        label={t('crm.callWorkflow.fields.condition')}
        hint={t('crm.callWorkflow.fields.conditionHint')}
        slotProps={{ htmlInput: { maxLength: CALL_WORKFLOW_LIMITS.condition + 20 } }}
      />
    </Stack>
  );
}
