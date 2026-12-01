import { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import FactCheckIcon from '@mui/icons-material/FactCheck';
import SaveIcon from '@mui/icons-material/Save';
import type { SimulatorScenarioInput } from '@duncit/gql-types';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { NONE } from '../../../studio/options';
import BasicsSection from './BasicsSection';
import RunSection from './RunSection';
import { scenarioSchema, toScenarioInput, type ScenarioForm } from './scenario.types';
import StepsSection from './StepsSection';
import VariablesSection from './VariablesSection';

interface Props {
  initial: ScenarioForm;
  /** False for somebody else's scenario: it can be read and checked, not saved. */
  canSave: boolean;
  busy: boolean;
  onSave: (input: SimulatorScenarioInput) => Promise<void>;
  onCheck: (input: SimulatorScenarioInput) => Promise<void>;
}

export default function ScenarioFormBody({ initial, canSave, busy, onSave, onCheck }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(
    () =>
      scenarioSchema({
        nameShort: t('simulatorStudio.editor.nameShort'),
        applicationRequired: t('simulatorStudio.editor.applicationRequired'),
        stepsRequired: t('simulatorStudio.editor.stepsRequired'),
        variableKey: t('simulatorStudio.editor.variableKeyRequired'),
        tooLong: (max) => t('simulatorStudio.step.tooLong', { vars: { max } }),
        range: (min, max) => t('simulatorStudio.step.range', { vars: { min, max } }),
      }),
    [t],
  );
  const { control, handleSubmit, setValue, subscribe } = useForm<ScenarioForm>({ resolver: zodResolver(schema), defaultValues: initial });

  // An application belongs to one environment, and an account to one application.
  useEffect(
    () =>
      subscribe({
        formState: { values: true },
        callback: ({ name }) => {
          if (name === 'environment') setValue('application_key', '');
          if (name === 'environment' || name === 'application_key') setValue('account_id', NONE);
        },
      }),
    [setValue, subscribe],
  );

  return (
    <Stack component="form" noValidate spacing={2} onSubmit={handleSubmit((form) => onSave(toScenarioInput(form)))}>
      <BasicsSection control={control} />
      <StepsSection control={control} />
      <VariablesSection control={control} />
      <RunSection control={control} />
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
        <DuncitButton variant="outlined" startIcon={<FactCheckIcon />} disabled={busy} onClick={handleSubmit((form) => onCheck(toScenarioInput(form)))}>
          {t('simulatorStudio.editor.check')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" startIcon={<SaveIcon />} loading={busy} disabled={!canSave}>
          {t('shell.common.save')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
