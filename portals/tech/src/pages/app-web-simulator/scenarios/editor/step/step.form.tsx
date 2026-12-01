import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Grid } from '@mui/material';
import type { SimulatorScenarioStepInput } from '@duncit/gql-types';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { FormActionsRow } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { optionsOf } from '../../../shared/labels';
import { STEP_ACTION_KEY } from '../../labels';
import { ACTION_FIELDS } from './actions';
import StepFields from './StepFields';
import { BLANK_STEP, stepSchema, toStepForm, toStepInput, type StepForm } from './step.types';

interface Props {
  /** The step to change; null starts an empty one. */
  step: SimulatorScenarioStepInput | null;
  onSubmit: (step: SimulatorScenarioStepInput) => void;
  onCancel: () => void;
}

const HALF = { xs: 12, sm: 6 } as const;

export default function StepFormBody({ step, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(
    () =>
      stepSchema({
        required: t('simulatorStudio.step.required'),
        needsTarget: t('simulatorStudio.step.needsTarget'),
        needsSomething: t('simulatorStudio.step.needsSomething'),
        mediaId: t('simulatorStudio.step.mediaIdWrong'),
        tooLong: (max) => t('simulatorStudio.step.tooLong', { vars: { max } }),
        range: (min, max) => t('simulatorStudio.step.range', { vars: { min, max } }),
      }),
    [t],
  );
  const { control, handleSubmit } = useForm<StepForm>({
    resolver: zodResolver(schema),
    defaultValues: step ? toStepForm(step) : BLANK_STEP,
  });
  const action = useWatch({ control, name: 'action' });

  return (
    <Grid container spacing={1} component="form" noValidate onSubmit={handleSubmit((form) => onSubmit(toStepInput(form)))}>
      <Grid size={12}>
        <RhfSelect control={control} name="action" label={t('simulatorStudio.step.action')} options={optionsOf(STEP_ACTION_KEY, t)} />
      </Grid>
      <StepFields control={control} fields={ACTION_FIELDS[action]} />
      <Grid size={HALF}>
        <RhfTextField control={control} name="note" label={t('simulatorStudio.step.note')} hint={t('simulatorStudio.step.noteHint')} />
      </Grid>
      <Grid size={HALF}>
        <RhfTextField control={control} name="chapter" label={t('simulatorStudio.step.chapter')} hint={t('simulatorStudio.step.chapterHint')} />
      </Grid>
      <Grid size={12}>
        <RhfTextField control={control} name="narration" label={t('simulatorStudio.step.narration')} hint={t('simulatorStudio.step.narrationHint')} multiline minRows={2} />
      </Grid>
      <Grid size={12}>
        <RhfSwitch control={control} name="optional" label={t('simulatorStudio.step.optional')} hint={t('simulatorStudio.step.optionalHint')} />
      </Grid>
      <FormActionsRow
        submitLabel={step ? t('simulatorStudio.step.change') : t('simulatorStudio.step.add')}
        secondaryAction={<DuncitButton onClick={onCancel}>{t('shell.common.cancel')}</DuncitButton>}
      />
    </Grid>
  );
}
