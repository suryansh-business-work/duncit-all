import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Box, DialogActions, DialogContent, Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import NumberField from '../../common/NumberField';
import { MAX_REASON, MIN_REASON } from '../../common/reason-form';
import { JOB_BOUNDS, SCHEDULE_KINDS, SCHEDULE_LABEL, jobSchema, needsField, type JobValues } from './job-form.types';
import TimeField from './TimeField';

interface Props {
  defaultValues: JobValues;
  busy: boolean;
  onCancel: () => void;
  onSubmit: (values: JobValues) => void | Promise<void>;
}

const LIMITS = ['max_duration_minutes', 'batch_size', 'retry_count', 'retry_interval_minutes', 'max_cpu_pct'] as const;
const LIMIT_LABEL: Record<(typeof LIMITS)[number], string> = {
  max_duration_minutes: 'analytics.clickstream.jobs.maxDuration',
  batch_size: 'analytics.clickstream.jobs.batchSize',
  retry_count: 'analytics.clickstream.jobs.retries',
  retry_interval_minutes: 'analytics.clickstream.jobs.retryInterval',
  max_cpu_pct: 'analytics.clickstream.jobs.maxCpu',
};

/** A job's schedule (the fields its kind reads), its time zone and window, and how hard it may work. */
export default function JobForm({ defaultValues, busy, onCancel, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control, handleSubmit } = useForm<JobValues>({
    defaultValues,
    resolver: zodResolver(
      jobSchema({
        range: (min, max) => t('analytics.clickstream.settings.range', { vars: { min, max } }),
        time: t('analytics.clickstream.jobs.timeFormat'),
        cronRequired: t('analytics.clickstream.jobs.cronRequired'),
        timezoneRequired: t('analytics.clickstream.delete.timezoneRequired'),
        reasonRequired: t('analytics.clickstream.reason.required', { vars: { min: MIN_REASON } }),
        reasonTooLong: t('analytics.clickstream.reason.tooLong', { vars: { max: MAX_REASON } }),
      })
    ),
    mode: 'onSubmit',
  });
  const kind = useWatch({ control, name: 'kind' });
  const bound = (key: keyof typeof JOB_BOUNDS) => ({ min: JOB_BOUNDS[key].min, max: JOB_BOUNDS[key].max });
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate data-testid="clickstream-job-form">
      <DialogContent dividers>
        <Stack spacing={2}>
          <RhfSelect<JobValues> control={control} name="kind" label={t('analytics.clickstream.jobs.schedule')} options={SCHEDULE_KINDS.map((value) => ({ value, label: t(SCHEDULE_LABEL[value]) }))} />
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
            {needsField(kind, 'every_minutes') && <NumberField<JobValues> control={control} name="every_minutes" label={t('analytics.clickstream.jobs.everyMinutes')} {...bound('every_minutes')} testId="clickstream-job-every" />}
            {needsField(kind, 'minute') && <NumberField<JobValues> control={control} name="minute" label={t('analytics.clickstream.jobs.minute')} {...bound('minute')} />}
            {needsField(kind, 'weekday') && <NumberField<JobValues> control={control} name="weekday" label={t('analytics.clickstream.jobs.weekday')} hint={t('analytics.clickstream.jobs.weekdayHint')} {...bound('weekday')} />}
            {needsField(kind, 'day_of_month') && <NumberField<JobValues> control={control} name="day_of_month" label={t('analytics.clickstream.jobs.dayOfMonth')} {...bound('day_of_month')} />}
            {needsField(kind, 'time_of_day') && <TimeField control={control} name="time_of_day" label={t('analytics.clickstream.jobs.timeOfDay')} />}
            {needsField(kind, 'cron') && <RhfTextField<JobValues> control={control} name="cron" size="small" label={t('analytics.clickstream.jobs.cron')} hint={t('analytics.clickstream.jobs.cronHint')} slotProps={{ htmlInput: { 'data-testid': 'clickstream-job-cron' } }} />}
          </Stack>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
            <RhfTextField<JobValues> control={control} name="timezone" size="small" required label={t('analytics.clickstream.delete.timezone')} />
            <TimeField control={control} name="window_start" label={t('analytics.clickstream.jobs.windowStart')} hint={t('analytics.clickstream.jobs.windowHint')} />
            <TimeField control={control} name="window_end" label={t('analytics.clickstream.jobs.windowEnd')} />
          </Stack>
          <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)' } }}>
            {LIMITS.map((key) => (
              <NumberField<JobValues> key={key} control={control} name={key} label={t(LIMIT_LABEL[key])} required {...bound(key)} testId={`clickstream-job-${key}`} />
            ))}
          </Box>
          <RhfTextField<JobValues> control={control} name="reason" required label={t('analytics.clickstream.reason.label')} slotProps={{ htmlInput: { maxLength: MAX_REASON, 'data-testid': 'clickstream-job-reason' } }} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onCancel} disabled={busy}>
          {t('analytics.clickstream.action.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" loading={busy} data-testid="clickstream-job-save">
          {t('analytics.clickstream.action.save')}
        </DuncitButton>
      </DialogActions>
    </form>
  );
}
