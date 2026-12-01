import { useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { APPROVAL_MODE_KEYS, CONCURRENCY_KEYS, optionsFrom } from '../../../lib/labels';
import { buildDetailsSchema, detailsValues, type DetailsFormProps, type DetailsValues } from './details.types';

/** A workflow's name and how its runs behave (RHF + Zod). */
export default function DetailsForm({ workflow, busy, onSubmit }: Readonly<DetailsFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => buildDetailsSchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<DetailsValues, unknown, DetailsValues>({
    values: detailsValues(workflow),
    resolver: zodResolver(schema) as unknown as Resolver<DetailsValues, unknown, DetailsValues>,
    mode: 'onTouched',
  });
  return (
    <Stack component="form" noValidate onSubmit={handleSubmit(onSubmit)} spacing={1.5} data-testid="workflow-details-form">
      <RhfTextField control={control} name="name" size="small" label={t('workflows.create.name')} />
      <RhfTextField control={control} name="description" size="small" label={t('workflows.create.description')} multiline minRows={2} />
      <RhfSelect control={control} name="approval_mode" size="small" label={t('workflows.details.approval')} hint={t('workflows.details.approvalHint')} options={optionsFrom(APPROVAL_MODE_KEYS, t)} />
      <RhfSelect control={control} name="concurrency" size="small" label={t('workflows.details.concurrency')} options={optionsFrom(CONCURRENCY_KEYS, t)} />
      <RhfTextField control={control} name="max_minutes" size="small" type="number" label={t('workflows.details.minutes')} hint={t('workflows.details.minutesRange')} />
      <RhfTextField control={control} name="tags" size="small" label={t('workflows.details.tags')} multiline minRows={2} />
      <RhfSwitch control={control} name="notify_on_failure" label={t('workflows.details.notify')} />
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('workflows.details.runsAs', { vars: { name: workflow.owner_name } })}
      </Typography>
      <DuncitButton type="submit" variant="contained" disabled={busy || !formState.isDirty} sx={{ alignSelf: 'flex-start' }}>
        {t('workflows.common.save')}
      </DuncitButton>
    </Stack>
  );
}
