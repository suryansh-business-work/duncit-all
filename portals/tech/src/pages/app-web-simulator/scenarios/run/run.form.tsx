import { useMemo } from 'react';
import { useFieldArray, useForm, useFormState, type Control } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, FormHelperText, Grid, Typography } from '@mui/material';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { FormActionsRow } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { NONE, type Option } from '../../studio/options';
import type { ScenarioRow } from '../queries';
import { VARIABLE_MAX, runSchema, toRunForm, type RunForm } from './run.types';

interface Props {
  scenario: ScenarioRow;
  devices: readonly Option[];
  accounts: readonly Option[];
  busy: boolean;
  onSubmit: (values: RunForm) => Promise<void>;
  onCancel: () => void;
}

/** Production is run only by somebody who says so. */
function ProductionConfirm({ control }: Readonly<{ control: Control<RunForm> }>) {
  const { t } = useTranslation();
  const { errors } = useFormState({ control, name: 'confirm_production' });
  return (
    <Grid size={12}>
      <Alert severity="warning">
        <RhfSwitch control={control} name="confirm_production" label={t('simulatorStudio.run.confirmProduction')} />
        {errors.confirm_production && <FormHelperText error>{errors.confirm_production.message}</FormHelperText>}
      </Alert>
    </Grid>
  );
}

function VariableFields({ control }: Readonly<{ control: Control<RunForm> }>) {
  const { t } = useTranslation();
  const { fields } = useFieldArray({ control, name: 'variables', keyName: 'fieldId' });
  if (fields.length === 0) return null;
  return (
    <>
      <Grid size={12}>
        <Typography variant="subtitle2">{t('simulatorStudio.run.variables')}</Typography>
      </Grid>
      {fields.map((field, index) => (
        <Grid key={field.fieldId} size={{ xs: 12, sm: 6 }}>
          <RhfTextField control={control} name={`variables.${index}.value`} label={field.label || field.key} />
        </Grid>
      ))}
    </>
  );
}

export default function RunFormBody({ scenario, devices, accounts, busy, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(
    () =>
      runSchema(scenario, {
        deviceRequired: t('simulatorStudio.run.deviceRequired'),
        confirmProduction: t('simulatorStudio.run.confirmRequired'),
        valueTooLong: t('simulatorStudio.run.valueTooLong', { vars: { max: VARIABLE_MAX } }),
      }),
    [scenario, t],
  );
  const { control, handleSubmit } = useForm<RunForm>({ resolver: zodResolver(schema), defaultValues: toRunForm(scenario) });
  const ownDevice = scenario.device_id ? [{ value: NONE, label: t('simulatorStudio.run.ownDevice') }] : [];
  const ownAccount = {
    value: NONE,
    label: scenario.account_id ? t('simulatorStudio.run.ownAccount') : t('simulatorStudio.run.guest'),
  };

  return (
    <Grid container spacing={1} component="form" noValidate onSubmit={handleSubmit(onSubmit)}>
      <Grid size={{ xs: 12, sm: 6 }}>
        <RhfSelect control={control} name="device_id" label={t('simulatorStudio.run.device')} options={[...ownDevice, ...devices]} />
      </Grid>
      <Grid size={{ xs: 12, sm: 6 }}>
        <RhfSelect control={control} name="account_id" label={t('simulatorStudio.run.account')} options={[ownAccount, ...accounts]} />
      </Grid>
      <Grid size={12}>
        <RhfSwitch control={control} name="record" label={t('simulatorStudio.run.record')} hint={t('simulatorStudio.run.recordHint')} />
      </Grid>
      <VariableFields control={control} />
      {scenario.environment === 'PRODUCTION' && <ProductionConfirm control={control} />}
      <FormActionsRow
        submitLabel={t('simulatorStudio.run.start')}
        startIcon={<PlayArrowIcon />}
        busy={busy}
        secondaryAction={
          <DuncitButton onClick={onCancel} disabled={busy}>
            {t('shell.common.cancel')}
          </DuncitButton>
        }
      />
    </Grid>
  );
}
