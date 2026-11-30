import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { waLeadListSchema } from './wa-lead-list.schema';
import type { WaLeadListFormProps, WaLeadListValues } from './wa-lead-list.types';

/** The name and description of a lead list, whichever way its leads are chosen. */
export default function WaLeadListForm({ formId, defaultValues, busy, onSubmit }: Readonly<WaLeadListFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => waLeadListSchema(t), [t]);
  const { control, handleSubmit } = useForm<WaLeadListValues>({ resolver: zodResolver(schema), defaultValues });
  return (
    <form id={formId} onSubmit={handleSubmit(onSubmit)} noValidate data-testid="wa-lead-list-form">
      <Stack spacing={2} sx={{ pt: 0.5 }}>
        <RhfTextField control={control} name="name" size="small" required disabled={busy} label={t('crmWaLeads.lists.name')} />
        <RhfTextField
          control={control}
          name="description"
          size="small"
          multiline
          minRows={2}
          disabled={busy}
          label={t('shell.common.description')}
          hint={t('crmWaLeads.lists.descriptionHint')}
        />
      </Stack>
    </form>
  );
}
