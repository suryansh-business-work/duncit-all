import { useMemo } from 'react';
import { Controller, useForm, useWatch, type Control, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Autocomplete, Stack, TextField } from '@mui/material';
import { DateTimePicker } from '@mui/x-date-pickers/DateTimePicker';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { supportedTimeZones, useTranslation } from '@duncit/shell';
import { cronOf } from '../cron';
import CronPreview from './CronPreview';
import { buildScheduleSchema, scheduleValues, type ScheduleFormProps, type ScheduleValues } from './schedule.types';
import WhenFields from './WhenFields';

interface FieldProps {
  control: Control<ScheduleValues>;
}

/** Empty follows the app's own time zone. */
function ZoneField({ control }: Readonly<FieldProps>) {
  const { t } = useTranslation();
  const zones = useMemo(supportedTimeZones, []);
  return (
    <Controller
      control={control}
      name="timezone"
      render={({ field: { value, onChange, onBlur } }) => (
        <Autocomplete
          options={zones.includes(value) || !value ? zones : [value, ...zones]}
          value={value || null}
          onChange={(_event, next) => onChange(next ?? '')}
          onBlur={onBlur}
          renderInput={(params) => <TextField {...params} label={t('workflows.schedule.timezone')} helperText=" " />}
        />
      )}
    />
  );
}

function MomentField({ control, name, label }: Readonly<FieldProps & { name: 'starts_at' | 'ends_at'; label: string }>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <DateTimePicker
          label={label}
          value={field.value}
          onChange={(date) => field.onChange(date)}
          slotProps={{ field: { clearable: true }, textField: { fullWidth: true, error: Boolean(fieldState.error), helperText: fieldState.error?.message ?? ' ' } }}
        />
      )}
    />
  );
}

/** Which workflow runs, when, and with what (RHF + Zod). */
export default function ScheduleForm({ formId, schedule, workflowId, workflows, onSubmit }: Readonly<ScheduleFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => buildScheduleSchema(t), [t]);
  const { control, handleSubmit } = useForm<ScheduleValues, unknown, ScheduleValues>({
    defaultValues: scheduleValues(schedule, workflowId),
    resolver: zodResolver(schema) as unknown as Resolver<ScheduleValues, unknown, ScheduleValues>,
  });
  const when = useWatch({ control }) as ScheduleValues;
  return (
    <Stack component="form" id={formId} noValidate onSubmit={handleSubmit(onSubmit)} spacing={1} sx={{ pt: 1 }} data-testid="workflow-schedule-form">
      <RhfSelect control={control} name="workflow_id" label={t('workflows.schedule.workflow')} options={workflows.map((workflow) => ({ value: workflow.id, label: workflow.name }))} disabled={schedule !== null} />
      <RhfTextField control={control} name="name" label={t('workflows.schedule.name')} />
      <WhenFields control={control} />
      <ZoneField control={control} />
      <CronPreview cron={cronOf(when)} timezone={when.timezone} />
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
        <MomentField control={control} name="starts_at" label={t('workflows.schedule.starts')} />
        <MomentField control={control} name="ends_at" label={t('workflows.schedule.ends')} />
      </Stack>
      <RhfTextField control={control} name="max_runs" type="number" label={t('workflows.schedule.maxRuns')} />
      <RhfTextField control={control} name="inputs_json" label={t('workflows.schedule.inputs')} hint={t('workflows.step.argsHint')} multiline minRows={2} />
      <RhfSwitch control={control} name="enabled" label={t('workflows.schedule.on')} />
    </Stack>
  );
}
