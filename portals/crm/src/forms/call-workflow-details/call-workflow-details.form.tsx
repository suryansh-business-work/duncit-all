import { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Grid, Stack } from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import { DuncitButton } from '@duncit/buttons';
import { RhfSwitch, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { makeCallWorkflowDetailsSchema } from '@duncit/forms/schemas';
import type { CallWorkflowDetailsFormProps, CallWorkflowDetailsValues } from './call-workflow-details.types';

const FIELDS = ['name', 'description', 'entry_conditions'] as const;
const NO_ISSUES: Readonly<Record<string, string>> = {};
const isField = (name: string): name is (typeof FIELDS)[number] => FIELDS.some((field) => field === name);

/**
 * A call workflow's own fields — its name, what it is for, when the AI should
 * pick it, and whether it is offered on calls — with the builder's Save. The
 * drawing is checked by the page once these are valid.
 */
export default function CallWorkflowDetailsForm({ defaultValues, fieldIssues = NO_ISSUES, submitting, onSubmit }: Readonly<CallWorkflowDetailsFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeCallWorkflowDetailsSchema(t), [t]);
  const { control, handleSubmit, setError } = useForm<CallWorkflowDetailsValues>({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    defaultValues,
  });

  useEffect(() => {
    for (const [name, message] of Object.entries(fieldIssues)) if (isField(name)) setError(name, { type: 'server', message });
  }, [fieldIssues, setError]);

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate data-testid="call-workflow-details-form">
      <Grid container spacing={1.5}>
        <Grid size={{ xs: 12, md: 4 }}>
          <RhfTextField control={control} name="name" size="small" required label={t('shell.common.name')} hint={t('crm.callWorkflow.nameHint')} />
        </Grid>
        <Grid size={{ xs: 12, md: 8 }}>
          <RhfTextField
            control={control}
            name="entry_conditions"
            size="small"
            required
            label={t('crm.callWorkflow.entryConditions')}
            hint={t('crm.callWorkflow.entryConditionsHint')}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 8 }}>
          <RhfTextField control={control} name="description" size="small" label={t('shell.common.description')} hint={t('crm.callWorkflow.descriptionHint')} />
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <RhfSwitch control={control} name="is_active" label={t('crm.common.active')} />
            <DuncitButton type="submit" variant="contained" startIcon={<SaveIcon />} loading={submitting}>
              {t('crm.callWorkflow.save')}
            </DuncitButton>
          </Stack>
        </Grid>
      </Grid>
    </form>
  );
}
