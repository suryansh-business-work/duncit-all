import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { XStack, YStack } from 'tamagui';
import { CALL_WORKFLOW_LIMITS as L } from '@duncit/forms/schemas';

import type { ChoiceOption } from '@/components/ChoiceField';
import { ChoiceField } from '@/components/ChoiceField';
import { DuncitButton } from '@/components/DuncitButton';
import { TextField } from '@/components/TextField';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';
import { makeWorkflowBranchSchema, type WorkflowBranchValues } from './workflow-branch.types';

interface Props {
  /** The step the branch leaves (its id names it in the condition message). */
  source: string;
  /** The steps this branch may lead to. */
  targets: readonly ChoiceOption[];
  values: WorkflowBranchValues;
  /** Its step has (or will have) several branches, so each needs a condition. */
  needsCondition: boolean;
  onSubmit: (values: WorkflowBranchValues) => void;
  onCancel: () => void;
}

/** Where a branch leads ("Next step") and when the AI takes it — the portal's arrow panel. */
export function WorkflowBranchForm({
  source,
  targets,
  values,
  needsCondition,
  onSubmit,
  onCancel,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const resolver = useMemo(
    () => formResolver<WorkflowBranchValues>(makeWorkflowBranchSchema(t, source, needsCondition)),
    [t, source, needsCondition],
  );
  const { control, handleSubmit } = useForm({ defaultValues: values, resolver });
  return (
    <YStack gap="$3">
      <ChoiceField
        control={control}
        name="target"
        label={t('crm.callWorkflow.panel.connectTo')}
        options={[...targets]}
        required
        testID="branch-target"
      />
      <TextField
        control={control}
        name="condition"
        label={t('crm.callWorkflow.fields.condition')}
        hint={t('crm.callWorkflow.fields.conditionHint')}
        maxLength={L.condition}
        required={needsCondition}
        testID="branch-condition"
      />
      <XStack gap="$2" justifyContent="flex-end">
        <DuncitButton
          label={t('shell.common.cancel')}
          variant="ghost"
          onPress={onCancel}
          testID="branch-cancel"
        />
        <DuncitButton
          label={t('crm.callWorkflow.panel.apply')}
          onPress={handleSubmit(onSubmit)}
          testID="branch-done"
        />
      </XStack>
    </YStack>
  );
}
