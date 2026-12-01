import { useMemo } from 'react';
import { useFormState, useWatch, type Control } from 'react-hook-form';
import { Alert, Grid } from '@mui/material';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import { ENVIRONMENT_KEY, optionsOf } from '../../../shared/labels';
import { NONE, withCurrent } from '../../../studio/options';
import { SCENARIO_STATUS_KEY } from '../../labels';
import { useScenarioChoices } from '../../useScenarioChoices';
import type { ScenarioForm } from './scenario.types';

const HALF = { xs: 12, md: 6 } as const;
const THIRD = { xs: 12, md: 4 } as const;

const EDITABLE_STATUS_KEY = { DRAFT: SCENARIO_STATUS_KEY.DRAFT, ACTIVE: SCENARIO_STATUS_KEY.ACTIVE };

/** What the scenario is, and where and as whom it runs. */
export default function BasicsSection({ control }: Readonly<{ control: Control<ScenarioForm> }>) {
  const { t } = useTranslation();
  const { defaultValues } = useFormState({ control });
  const [environment, applicationKey, deviceId, accountId] = useWatch({
    control,
    name: ['environment', 'application_key', 'device_id', 'account_id'],
  });
  const { error, devices, applications, accounts } = useScenarioChoices(environment, applicationKey);
  const savedApplication = environment === defaultValues?.environment ? applicationKey : '';
  const options = useMemo(
    () => ({
      applications: withCurrent(applications, savedApplication),
      devices: withCurrent([{ value: NONE, label: t('simulatorStudio.editor.noDevice') }, ...devices], deviceId),
      accounts: withCurrent([{ value: NONE, label: t('simulatorStudio.editor.noAccount') }, ...accounts], accountId),
    }),
    [t, applications, devices, accounts, savedApplication, deviceId, accountId],
  );

  return (
    <SectionCard title={t('simulatorStudio.editor.basics')}>
      <Grid container spacing={1}>
        {error && (
          <Grid size={12}>
            <Alert severity="error">{parseApiError(error)}</Alert>
          </Grid>
        )}
        <Grid size={HALF}>
          <RhfTextField control={control} name="name" label={t('shell.common.name')} required />
        </Grid>
        <Grid size={HALF}>
          <RhfSelect control={control} name="status" label={t('shell.common.status')} hint={t('simulatorStudio.editor.statusHint')} options={optionsOf(EDITABLE_STATUS_KEY, t)} />
        </Grid>
        <Grid size={12}>
          <RhfTextField control={control} name="description" label={t('shell.common.description')} multiline minRows={2} />
        </Grid>
        <Grid size={THIRD}>
          <RhfSelect control={control} name="environment" label={t('simulatorStudio.scenarios.environment')} options={optionsOf(ENVIRONMENT_KEY, t)} />
        </Grid>
        <Grid size={THIRD}>
          <RhfSelect control={control} name="application_key" label={t('simulatorStudio.scenarios.application')} options={options.applications} required />
        </Grid>
        <Grid size={THIRD}>
          <RhfSelect control={control} name="device_id" label={t('simulatorStudio.run.device')} options={options.devices} />
        </Grid>
        <Grid size={THIRD}>
          <RhfSelect control={control} name="account_id" label={t('simulatorStudio.run.account')} options={options.accounts} />
        </Grid>
        <Grid size={THIRD}>
          <RhfTextField control={control} name="role_label" label={t('simulatorStudio.scenarios.role')} hint={t('simulatorStudio.editor.roleHint')} />
        </Grid>
        <Grid size={THIRD}>
          <RhfSwitch control={control} name="shared" label={t('simulatorStudio.editor.shared')} hint={t('simulatorStudio.editor.sharedHint')} />
        </Grid>
        <Grid size={HALF}>
          <RhfTextField control={control} name="preconditions" label={t('simulatorStudio.editor.preconditions')} multiline minRows={2} />
        </Grid>
        <Grid size={HALF}>
          <RhfTextField control={control} name="expected_result" label={t('simulatorStudio.editor.expected')} multiline minRows={2} />
        </Grid>
      </Grid>
    </SectionCard>
  );
}
