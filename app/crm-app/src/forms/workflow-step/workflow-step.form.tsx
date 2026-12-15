import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { XStack, YStack } from 'tamagui';
import {
  CALL_WORKFLOW_ACTIONS,
  CALL_WORKFLOW_ACTION_KEYS,
  CALL_WORKFLOW_DATA_SOURCES,
  CALL_WORKFLOW_DATA_SOURCE_KEYS,
  CALL_WORKFLOW_LIMITS as L,
  type CallWorkflowNodeType,
} from '@duncit/forms/schemas';

import { ChoiceField } from '@/components/ChoiceField';
import { DuncitButton } from '@/components/DuncitButton';
import { TextField } from '@/components/TextField';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';
import { makeCallWorkflowNodeSchema, type CallWorkflowNodeValues } from './workflow-step.types';

interface Props {
  values: CallWorkflowNodeValues;
  onSubmit: (values: CallWorkflowNodeValues) => void;
  onCancel: () => void;
}

/** The text field's name for each step type that has one (callWorkflowHasText; the portal's side panel). */
const TEXT_LABEL: Partial<Record<CallWorkflowNodeType, string>> = {
  say: 'crm.callWorkflow.fields.textSay',
  ask: 'crm.callWorkflow.fields.textAsk',
  condition: 'crm.callWorkflow.fields.textCondition',
  end: 'crm.callWorkflow.fields.textEnd',
};

/**
 * One step's settings, as the portal's side panel has them: a short label,
 * and by type the line, question or check (say, ask, condition, end), the data
 * it reads (data) or the CRM action it runs (action) with that action's stage,
 * note and callback delay.
 */
export function WorkflowStepForm({ values, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useTranslation();
  const resolver = useMemo(
    () => formResolver<CallWorkflowNodeValues>(makeCallWorkflowNodeSchema(t)),
    [t],
  );
  const { control, handleSubmit } = useForm({ defaultValues: values, resolver });
  const action = useWatch({ control, name: 'action' });
  const { type } = values;
  const options = useMemo(
    () => ({
      source: CALL_WORKFLOW_DATA_SOURCES.map((v) => ({
        value: v,
        label: t(CALL_WORKFLOW_DATA_SOURCE_KEYS[v]),
      })),
      action: CALL_WORKFLOW_ACTIONS.map((v) => ({
        value: v,
        label: t(CALL_WORKFLOW_ACTION_KEYS[v]),
      })),
    }),
    [t],
  );
  const textLabel = TEXT_LABEL[type];
  return (
    <YStack gap="$3">
      <TextField
        control={control}
        name="label"
        label={t('crm.callWorkflow.fields.label')}
        hint={t('crm.callWorkflow.fields.labelHint')}
        maxLength={L.label}
        testID="step-label"
      />
      {textLabel ? (
        <TextField
          control={control}
          name="text"
          label={t(textLabel)}
          hint={t('crm.callWorkflow.fields.textHint')}
          multiline
          maxLength={L.text}
          required={type !== 'end'}
          testID="step-text"
        />
      ) : null}
      {type === 'data' ? (
        <ChoiceField
          control={control}
          name="source"
          label={t('crm.callWorkflow.fields.source')}
          options={options.source}
          required
          testID="step-source"
        />
      ) : null}
      {type === 'action' ? (
        <ChoiceField
          control={control}
          name="action"
          label={t('crm.callWorkflow.fields.action')}
          options={options.action}
          required
          testID="step-action"
        />
      ) : null}
      {type === 'action' && action === 'set_lead_stage' ? (
        <TextField
          control={control}
          name="stage"
          label={t('crm.callWorkflow.fields.stage')}
          hint={t('crm.callWorkflow.fields.stageHint')}
          maxLength={L.label}
          required
          testID="step-stage"
        />
      ) : null}
      {type === 'action' && (action === 'schedule_callback' || action === 'add_note') ? (
        <TextField
          control={control}
          name="note"
          label={t('crm.callWorkflow.fields.note')}
          hint={t('crm.callWorkflow.fields.noteHint')}
          multiline
          maxLength={L.text}
          testID="step-note"
        />
      ) : null}
      {type === 'action' && action === 'schedule_callback' ? (
        <TextField
          control={control}
          name="callback_in_hours"
          label={t('crm.callWorkflow.fields.callbackHours')}
          hint={t('crm.callWorkflow.fields.callbackHint')}
          keyboardType="number-pad"
          numeric={{ nullable: true }}
          testID="step-hours"
        />
      ) : null}
      <XStack gap="$2" justifyContent="flex-end">
        <DuncitButton
          label={t('shell.common.cancel')}
          variant="ghost"
          onPress={onCancel}
          testID="step-cancel"
        />
        <DuncitButton
          label={t('crm.callWorkflow.panel.apply')}
          onPress={handleSubmit(onSubmit)}
          testID="step-done"
        />
      </XStack>
    </YStack>
  );
}
