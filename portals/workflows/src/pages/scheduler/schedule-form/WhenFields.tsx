import { Controller, useWatch, type Control } from 'react-hook-form';
import { Stack } from '@mui/material';
import { TimePicker } from '@mui/x-date-pickers/TimePicker';
import { dateToTimeOfDay, timeOfDayToDate } from '@duncit/datetime';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { optionsFrom } from '../../../lib/labels';
import { DEFAULT_WHEN, REPEAT_KEYS, WEEKDAY_KEYS } from '../cron';
import type { ScheduleValues } from './schedule.types';

function TimeField({ control }: Readonly<{ control: Control<ScheduleValues> }>) {
  const { t } = useTranslation();
  return (
    <Controller
      control={control}
      name="time"
      render={({ field }) => (
        <TimePicker
          label={t('workflows.schedule.time')}
          value={timeOfDayToDate(field.value, DEFAULT_WHEN.time)}
          onChange={(next) => field.onChange(dateToTimeOfDay(next, field.value))}
          slotProps={{ textField: { fullWidth: true, helperText: ' ' } }}
        />
      )}
    />
  );
}

/** How often it repeats, and only what that needs. */
export default function WhenFields({ control }: Readonly<{ control: Control<ScheduleValues> }>) {
  const { t } = useTranslation();
  const repeat = useWatch({ control, name: 'repeat' });
  const timed = repeat === 'DAILY' || repeat === 'WEEKLY' || repeat === 'MONTHLY';
  return (
    <Stack spacing={1}>
      <RhfSelect control={control} name="repeat" label={t('workflows.schedule.repeat')} options={optionsFrom(REPEAT_KEYS, t)} />
      {repeat === 'HOURS' ? <RhfTextField control={control} name="hours" type="number" label={t('workflows.schedule.hours')} /> : null}
      {repeat === 'WEEKLY' ? <RhfSelect control={control} name="weekday" label={t('workflows.schedule.weekday')} options={optionsFrom(WEEKDAY_KEYS, t)} /> : null}
      {repeat === 'MONTHLY' ? <RhfTextField control={control} name="monthday" type="number" label={t('workflows.schedule.monthday')} /> : null}
      {timed ? <TimeField control={control} /> : null}
      {repeat === 'CRON' ? <RhfTextField control={control} name="cron" label={t('workflows.schedule.cron')} /> : null}
    </Stack>
  );
}
