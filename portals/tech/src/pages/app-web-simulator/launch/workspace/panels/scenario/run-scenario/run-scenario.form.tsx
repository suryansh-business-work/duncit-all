import { useEffect, useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfSwitch } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import type { RunnableScenario } from '../queries';
import { BLANK_RUN, runScenarioSchema, type RunScenarioValues } from './run-scenario.types';

interface Props {
  scenarios: readonly RunnableScenario[];
  busy: boolean;
  /** Recording needs its own permission. */
  canRecord: boolean;
  onSubmit: (values: RunScenarioValues) => Promise<void>;
}

/** Which scenario to run in the open session. */
export default function RunScenarioFormBody({ scenarios, busy, canRecord, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => runScenarioSchema({ scenarioRequired: t('simulator.scenario.required') }), [t]);
  const { control, handleSubmit, setValue } = useForm<RunScenarioValues>({ resolver: zodResolver(schema), defaultValues: BLANK_RUN });
  const chosen = useWatch({ control, name: 'scenario_id' });
  const records = scenarios.find(({ id }) => id === chosen)?.record ?? false;

  // A scenario says whether it is recorded; the person may say otherwise.
  useEffect(() => {
    setValue('record', canRecord && records);
  }, [canRecord, chosen, records, setValue]);

  return (
    <Stack component="form" noValidate spacing={0.5} onSubmit={handleSubmit(onSubmit)} aria-label={t('simulator.scenario.formLabel')}>
      <RhfSelect control={control} name="scenario_id" size="small" label={t('simulator.panel.scenario')} options={scenarios.map(({ id, name }) => ({ value: id, label: name }))} />
      {canRecord && <RhfSwitch control={control} name="record" label={t('simulator.scenario.record')} hint={t('simulator.scenario.recordHint')} />}
      <DuncitButton type="submit" variant="contained" loading={busy} sx={{ alignSelf: 'flex-start' }}>
        {t('simulator.scenario.run')}
      </DuncitButton>
    </Stack>
  );
}
