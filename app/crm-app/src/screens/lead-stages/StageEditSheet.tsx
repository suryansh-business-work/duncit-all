import { useEffect, useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Text, XStack } from 'tamagui';
import {
  CRM_STAGE_LIMITS as L,
  CRM_STAGE_OUTCOMES,
  CRM_STAGE_PHASES,
  CRM_STAGE_TONES,
  crmBlankStage,
  type CrmStageDraft,
} from '@duncit/utils';
import { makeCrmStageSchema } from '@duncit/forms/schemas';

import { ChoiceField } from '@/components/ChoiceField';
import { DuncitButton } from '@/components/DuncitButton';
import { TextField } from '@/components/TextField';
import { OUTCOME_OPTION_KEY, PHASE_KEY, TONE_KEY } from '@/features/leads-funnel/stageCopy';
import { useTranslation } from '@/hooks/useTranslation';
import { TabSheet } from '@/screens/lead/tabs/TabSheet';
import { formResolver } from '@/utils/form-resolver';

interface Props {
  /** The stage being edited; null while the sheet is closed. */
  stage: CrmStageDraft | null;
  onDone: (stage: CrmStageDraft) => void;
  onClose: () => void;
}

/**
 * One stage in a sheet: name, outcome, funnel half, colour, win chance, days
 * in stage, description and exit criteria — the portal's stage dialog, under
 * the shared stage rules. Done puts the stage back into the list (nothing is
 * saved until the list is).
 */
export function StageEditSheet({ stage, onDone, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const resolver = useMemo(() => formResolver<CrmStageDraft>(makeCrmStageSchema(t)), [t]);
  const { control, handleSubmit, reset, setValue } = useForm<CrmStageDraft>({
    resolver,
    defaultValues: stage ?? crmBlankStage(),
  });
  useEffect(() => {
    if (stage) reset(stage);
  }, [stage, reset]);
  const [outcome, typed] = useWatch({ control, name: ['outcome', 'name'] });
  const open = outcome === 'OPEN';
  const name = typed.trim() || t('crmFunnel.stages.untitled');
  const options = useMemo(
    () => ({
      outcome: CRM_STAGE_OUTCOMES.map((v) => ({ value: v, label: t(OUTCOME_OPTION_KEY[v]) })),
      phase: CRM_STAGE_PHASES.map((v) => ({ value: v, label: t(PHASE_KEY[v]) })),
      tone: CRM_STAGE_TONES.map((v) => ({ value: v, label: t(TONE_KEY[v]) })),
    }),
    [t],
  );

  // A closed stage has no win chance or day limit; an open one starts from the usual ones.
  const onOutcome = (picked: { value: string } | null) => {
    const blank = crmBlankStage(picked?.value === 'OPEN' ? 'OPEN' : 'WON');
    setValue('probability', blank.probability, { shouldValidate: true });
    setValue('target_days', blank.target_days, { shouldValidate: true });
  };

  return (
    <TabSheet
      open={stage !== null}
      title={t('crmFunnel.stages.edit', { vars: { name } })}
      onClose={onClose}
      testID="stage-sheet"
    >
      <TextField
        control={control}
        name="name"
        label={t('crmFunnel.stages.fields.name')}
        maxLength={L.name}
        required
        testID="stage-name"
      />
      <ChoiceField
        control={control}
        name="outcome"
        label={t('crmFunnel.stages.fields.outcome')}
        options={options.outcome}
        onPick={onOutcome}
        testID="stage-outcome"
      />
      {open ? (
        <>
          <ChoiceField
            control={control}
            name="phase"
            label={t('crmFunnel.stages.fields.phase')}
            options={options.phase}
            testID="stage-phase"
          />
          <TextField
            control={control}
            name="probability"
            label={t('crmFunnel.stages.fields.probability')}
            hint={t('crmFunnel.stages.fields.probabilityHint')}
            keyboardType="number-pad"
            numeric={{ nullable: true }}
            testID="stage-probability"
          />
          <TextField
            control={control}
            name="target_days"
            label={t('crmFunnel.stages.fields.targetDays')}
            hint={t('crmFunnel.stages.fields.targetDaysHint')}
            keyboardType="number-pad"
            numeric={{ nullable: true }}
            testID="stage-target-days"
          />
        </>
      ) : null}
      <ChoiceField
        control={control}
        name="tone"
        label={t('crmFunnel.stages.fields.tone')}
        options={options.tone}
        testID="stage-tone"
      />
      <TextField
        control={control}
        name="description"
        label={t('crmFunnel.stages.fields.description')}
        multiline
        maxLength={L.description}
        testID="stage-description"
      />
      <TextField
        control={control}
        name="exit_criteria"
        label={t('crmFunnel.stages.fields.exitCriteria')}
        hint={t('crmFunnel.stages.fields.exitCriteriaHint')}
        multiline
        maxLength={L.exitCriteria}
        testID="stage-exit-criteria"
      />
      <Text color="$muted" fontSize="$2">
        {t('crmApp.leadStages.saveHint')}
      </Text>
      <XStack gap="$2" justifyContent="flex-end">
        <DuncitButton
          label={t('crmFunnel.common.cancel')}
          variant="ghost"
          onPress={onClose}
          testID="stage-cancel"
        />
        <DuncitButton
          label={t('crmFunnel.stages.done')}
          onPress={handleSubmit(onDone)}
          testID="stage-done"
        />
      </XStack>
    </TabSheet>
  );
}
