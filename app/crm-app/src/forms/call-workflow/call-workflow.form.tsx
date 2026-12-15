import { useMemo, type ReactNode } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';
import { CALL_WORKFLOW_LIMITS as L } from '@duncit/forms/schemas';

import { DuncitButton } from '@/components/DuncitButton';
import { TextField } from '@/components/TextField';
import { Toggle } from '@/components/Toggle';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';
import {
  isDetailField,
  makeCallWorkflowDetailsSchema,
  type CallWorkflowDetailsValues,
  type CallWorkflowIssue,
} from './call-workflow.types';

interface Props {
  values: CallWorkflowDetailsValues;
  submitLabel: string;
  /** Saves; the problems it gives back on the workflow's own fields show under them. */
  onSubmit: (values: CallWorkflowDetailsValues) => Promise<readonly CallWorkflowIssue[]>;
  /** The steps, between the workflow's fields and Save. */
  children?: ReactNode;
}

/** Name, description, when the AI should pick it, Active, its steps and Save — the portal's editor. */
export function CallWorkflowForm({ values, submitLabel, onSubmit, children }: Readonly<Props>) {
  const { t } = useTranslation();
  const resolver = useMemo(
    () => formResolver<CallWorkflowDetailsValues>(makeCallWorkflowDetailsSchema(t)),
    [t],
  );
  const { control, handleSubmit, formState, setError } = useForm({
    defaultValues: values,
    resolver,
    mode: 'onTouched',
  });
  const submit = async (next: CallWorkflowDetailsValues) => {
    const issues = await onSubmit(next);
    for (const { field, message } of issues) {
      if (isDetailField(field)) setError(field, { type: 'server', message });
    }
  };
  return (
    <YStack gap="$3">
      <TextField
        control={control}
        name="name"
        label={t('shell.common.name')}
        hint={t('crm.callWorkflow.nameHint')}
        maxLength={L.name}
        required
        testID="workflow-name"
      />
      <TextField
        control={control}
        name="description"
        label={t('shell.common.description')}
        hint={t('crm.callWorkflow.descriptionHint')}
        multiline
        maxLength={L.description}
        testID="workflow-description"
      />
      <TextField
        control={control}
        name="entry_conditions"
        label={t('crm.callWorkflow.entryConditions')}
        hint={t('crm.callWorkflow.entryConditionsHint')}
        multiline
        maxLength={L.entryConditions}
        required
        testID="workflow-entry"
      />
      <Controller
        control={control}
        name="is_active"
        render={({ field }) => (
          <XStack alignItems="center" gap="$3">
            <Toggle
              checked={field.value}
              onChange={field.onChange}
              label={t('crm.common.active')}
              testID="workflow-active"
            />
            <Text>{t('crm.common.active')}</Text>
          </XStack>
        )}
      />
      {children}
      <DuncitButton
        label={formState.isSubmitting ? t('shell.common.saving') : submitLabel}
        onPress={handleSubmit(submit)}
        loading={formState.isSubmitting}
        fullWidth
        testID="workflow-save"
      />
    </YStack>
  );
}
