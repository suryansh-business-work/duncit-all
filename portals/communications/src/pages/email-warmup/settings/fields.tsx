import { Controller, type Control, type FieldPath } from 'react-hook-form';
import { TextField } from '@mui/material';
import { TimePicker } from '@mui/x-date-pickers/TimePicker';
import { dateToTimeOfDay, timeOfDayToDate } from '@duncit/app-settings';
import type { WarmupSettingsValues } from './warmup-settings.types';

type NumberName = 'start_per_day' | 'ramp_per_day' | 'max_per_day' | 'reply_rate' | 'pause_failure_rate';

interface FieldProps<N extends FieldPath<WarmupSettingsValues>> {
  control: Control<WarmupSettingsValues>;
  name: N;
  label: string;
  hint: string;
}

/** A whole-number setting; an empty box is sent as NaN so the schema names it. */
export function NumberField({ control, name, label, hint }: Readonly<FieldProps<NumberName>>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <TextField
          name={field.name}
          inputRef={field.ref}
          onBlur={field.onBlur}
          value={Number.isNaN(field.value) ? '' : field.value}
          onChange={(e) => field.onChange(e.target.value === '' ? Number.NaN : Number(e.target.value))}
          type="number"
          label={label}
          error={!!fieldState.error}
          helperText={fieldState.error?.message ?? hint}
          slotProps={{ htmlInput: { 'data-testid': `warmup-${name}`, inputMode: 'numeric', min: 0 } }}
          sx={{ flex: 1, minWidth: 180 }}
        />
      )}
    />
  );
}

/** One end of the sending window, kept as HH:mm in the settings. */
export function TimeField({ control, name, label, hint }: Readonly<FieldProps<'window_start' | 'window_end'>>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <TimePicker
          label={label}
          value={timeOfDayToDate(field.value, '00:00')}
          onChange={(value) => field.onChange(dateToTimeOfDay(value, field.value))}
          slotProps={{
            textField: { error: !!fieldState.error, helperText: fieldState.error?.message ?? hint, sx: { flex: 1, minWidth: 180 } },
          }}
        />
      )}
    />
  );
}
