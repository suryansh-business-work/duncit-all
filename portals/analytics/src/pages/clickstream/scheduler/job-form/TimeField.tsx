import { Controller, type Control } from 'react-hook-form';
import { TimePicker } from '@mui/x-date-pickers/TimePicker';
import { dateToTimeOfDay, timeOfDayToDate } from '@duncit/app-settings';
import type { JobValues } from './job-form.types';

interface Props {
  control: Control<JobValues>;
  name: 'time_of_day' | 'window_start' | 'window_end';
  label: string;
  hint?: string;
}

/** A time of day kept as `HH:mm`; an empty one (no window) stays empty. */
export default function TimeField({ control, name, label, hint }: Readonly<Props>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <TimePicker
          label={label}
          value={field.value ? timeOfDayToDate(field.value, field.value) : null}
          onChange={(date) => field.onChange(date && !Number.isNaN(date.getTime()) ? dateToTimeOfDay(date, '') : '')}
          slotProps={{ textField: { size: 'small', error: Boolean(fieldState.error), helperText: fieldState.error?.message ?? hint, id: `clickstream-job-${name}` } }}
        />
      )}
    />
  );
}
