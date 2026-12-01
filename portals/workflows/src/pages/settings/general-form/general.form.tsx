import { useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Grid, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfSwitch, RhfTextField } from '@duncit/forms';
import { RhfModelSelect, useTranslation } from '@duncit/shell';
import { buildGeneralSchema, generalValues, type GeneralFormProps, type GeneralValues } from './general.types';

/** How workflows run (RHF + Zod). */
export default function GeneralForm({ settings, busy, onSubmit }: Readonly<GeneralFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => buildGeneralSchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<GeneralValues, unknown, GeneralValues>({
    values: generalValues(settings),
    resolver: zodResolver(schema) as unknown as Resolver<GeneralValues, unknown, GeneralValues>,
    mode: 'onTouched',
  });
  const numbers = [
    { name: 'max_parallel_runs' as const, label: t('workflows.settings.parallel') },
    { name: 'max_runs_per_day' as const, label: t('workflows.settings.perDay') },
    { name: 'approval_hours' as const, label: t('workflows.settings.approvalHours') },
    { name: 'retention_days' as const, label: t('workflows.settings.retention') },
  ];
  return (
    <Stack component="form" noValidate onSubmit={handleSubmit(onSubmit)} spacing={2} sx={{ maxWidth: 820 }} data-testid="workflow-general-form">
      <RhfModelSelect control={control} name="default_model" kind="CHAT" label={t('workflows.settings.model')} hint={t('workflows.settings.modelHint')} />
      <RhfSwitch control={control} name="allow_agents" label={t('workflows.settings.agents')} hint={t('workflows.settings.agentsHint')} />
      <Grid container spacing={2}>
        {numbers.map((field) => (
          <Grid key={field.name} size={{ xs: 12, sm: 6 }}>
            <RhfTextField control={control} name={field.name} type="number" label={field.label} />
          </Grid>
        ))}
      </Grid>
      <RhfSwitch control={control} name="notify_approvals_email" label={t('workflows.settings.emailApprovals')} />
      <DuncitButton type="submit" variant="contained" disabled={busy || !formState.isDirty} sx={{ alignSelf: 'flex-start' }}>
        {t('workflows.common.save')}
      </DuncitButton>
    </Stack>
  );
}
