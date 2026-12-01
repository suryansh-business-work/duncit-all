import { useMemo } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { DialogActions, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import MomentInZone from '../../component-form/MomentInZone';
import { scheduleSchema, toDates, toScheduleValues, type ScheduleFormProps, type ScheduleFormValues } from './schedule.types';

/** The dates a record is published for. */
export default function ScheduleForm({ record, endRequired, busy, onSubmit, onCancel }: Readonly<ScheduleFormProps>) {
  const { t } = useTranslation();
  const resolver = useMemo(() => zodResolver(scheduleSchema(endRequired, t)), [endRequired, t]);
  const form = useForm<ScheduleFormValues>({ defaultValues: toScheduleValues(record), resolver, mode: 'onTouched' });

  return (
    <FormProvider {...form}>
      <form noValidate onSubmit={form.handleSubmit((values) => onSubmit(toDates(values)))} aria-label={t('marketing.websiteExperience.action.schedule')}>
        <Stack spacing={2}>
          <Typography variant="body2">{t('marketing.websiteExperience.scheduleText')}</Typography>
          <MomentInZone name="starts_at" label={t('marketing.websiteExperience.startsAt')} required />
          <MomentInZone name="ends_at" label={t('marketing.websiteExperience.endsAt')} required={endRequired} clearable={!endRequired} />
        </Stack>
        <DialogActions sx={{ px: 0, pb: 0 }}>
          <DuncitButton onClick={onCancel} disabled={busy}>
            {t('shell.common.cancel')}
          </DuncitButton>
          <DuncitButton type="submit" variant="contained" loading={busy}>
            {t('marketing.websiteExperience.action.schedule')}
          </DuncitButton>
        </DialogActions>
      </form>
    </FormProvider>
  );
}
