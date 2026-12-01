import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import type { SimulatorStepInput } from '@duncit/gql-types';
import { STEP_ACTION_KEY } from '../../../../../scenarios/labels';
import { labelOf, optionsOf, type KeyMap } from '../../../../../shared/labels';
import { DIRECTION_KEY, TARGET_BY_KEY } from '../../stepLabels';
import { BLANK_STEP, STEP_CHOICES, needsTarget, needsValue, stepSchema, toStep, type StepValues } from './step.types';

/** What the value is, for a step whose value is not just text. */
const VALUE_LABEL: KeyMap = {
  NAVIGATE: 'simulator.steps.valueUrl',
  PRESS: 'simulator.steps.valueKey',
  SELECT: 'simulator.steps.valueOption',
  ASSERT_URL: 'simulator.steps.valueUrlPart',
};

/** Writes one step: what to do, to which element, with which value. */
export default function StepFormBody({ onSubmit }: Readonly<{ onSubmit: (step: SimulatorStepInput) => void }>) {
  const { t } = useTranslation();
  const schema = useMemo(
    () =>
      stepSchema({
        roleRequired: t('simulator.steps.roleRequired'),
        targetRequired: t('simulator.steps.targetRequired'),
        valueRequired: t('simulator.steps.valueRequired'),
        tooLong: t('simulator.steps.tooLong'),
      }),
    [t],
  );
  const { control, handleSubmit, reset } = useForm<StepValues>({ resolver: zodResolver(schema), defaultValues: BLANK_STEP });
  const action = useWatch({ control, name: 'action' });
  const by = useWatch({ control, name: 'by' });
  const submit = (values: StepValues) => {
    onSubmit(toStep(values));
    reset({ ...BLANK_STEP, action: values.action, by: values.by, role: values.role });
  };

  return (
    <Stack component="form" noValidate spacing={0.5} onSubmit={handleSubmit(submit)} aria-label={t('simulator.steps.formLabel')}>
      <RhfSelect control={control} name="action" size="small" label={t('simulator.steps.action')} options={STEP_CHOICES.map((value) => ({ value, label: labelOf(STEP_ACTION_KEY, value, t) }))} />
      {needsTarget(action) && (
        <>
          <RhfSelect control={control} name="by" size="small" label={t('simulator.steps.by')} options={optionsOf(TARGET_BY_KEY, t)} />
          {by === 'ROLE' && <RhfTextField control={control} name="role" size="small" label={t('simulator.targetBy.roleName')} hint={t('simulator.steps.roleHint')} />}
          <RhfTextField control={control} name="target" size="small" label={by === 'ROLE' ? t('simulator.steps.elementName') : labelOf(TARGET_BY_KEY, by, t)} />
        </>
      )}
      {needsValue(action) && (
        <RhfTextField control={control} name="value" size="small" label={t(VALUE_LABEL[action] ?? 'simulator.steps.value')} hint={t('simulator.steps.valueHint')} autoComplete="off" />
      )}
      {action === 'SWIPE' && <RhfSelect control={control} name="direction" size="small" label={t('simulator.steps.direction')} options={optionsOf(DIRECTION_KEY, t)} />}
      <DuncitButton type="submit" variant="outlined" sx={{ alignSelf: 'flex-start' }}>
        {t('simulator.steps.add')}
      </DuncitButton>
    </Stack>
  );
}
