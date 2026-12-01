import { useController, useFormContext } from 'react-hook-form';
import { TextField } from '@mui/material';
import { TimePicker } from '@mui/x-date-pickers/TimePicker';
import { dateToTimeOfDay, timeOfDayToDate } from '@duncit/app-settings';
import WaChipsField from '../../components/wa-shared/WaChipsField';
import type { WaSafetyFormValues, WaSafetyNumberField } from './wa-safety.types';

interface FieldProps<Name> {
  name: Name;
  label: string;
  hint?: string;
}

const MIDNIGHT = '00:00';

/** A whole number; an emptied box is not a number, which the schema refuses. */
export function NumberField({ name, label, hint }: Readonly<FieldProps<WaSafetyNumberField>>) {
  const { control } = useFormContext<WaSafetyFormValues>();
  const { field, fieldState } = useController({ control, name });
  return (
    <TextField
      type="number"
      size="small"
      fullWidth
      label={label}
      name={field.name}
      inputRef={field.ref}
      value={Number.isNaN(field.value) ? '' : field.value}
      onBlur={field.onBlur}
      onChange={(event) => field.onChange(event.target.value === '' ? Number.NaN : Number(event.target.value))}
      error={!!fieldState.error}
      helperText={fieldState.error?.message ?? hint ?? ' '}
      slotProps={{ htmlInput: { step: 1, 'data-testid': `wa-safety-${name}` } }}
    />
  );
}

/** An HH:mm value on the MUI X time picker, in the admin's clock format. */
export function TimeField({ name, label, hint }: Readonly<FieldProps<'send_from' | 'send_until'>>) {
  const { control } = useFormContext<WaSafetyFormValues>();
  const { field, fieldState } = useController({ control, name });
  return (
    <TimePicker
      label={label}
      value={timeOfDayToDate(field.value, MIDNIGHT)}
      onChange={(next) => field.onChange(dateToTimeOfDay(next, field.value))}
      slotProps={{
        textField: {
          size: 'small',
          fullWidth: true,
          error: !!fieldState.error,
          helperText: fieldState.error?.message ?? hint ?? ' ',
        },
      }}
    />
  );
}

/** The words a person can reply with to be left alone. */
export function KeywordsField({ label, hint }: Readonly<{ label: string; hint: string }>) {
  const { control } = useFormContext<WaSafetyFormValues>();
  const { field, fieldState } = useController({ control, name: 'opt_out_keywords' });
  // A word that is too long is an error of its own row in the array.
  const errors: unknown = fieldState.error;
  const rowError = Array.isArray(errors) ? (errors as ({ message?: string } | undefined)[]).find((item) => item?.message) : undefined;
  return (
    <WaChipsField
      label={label}
      value={field.value}
      onChange={field.onChange}
      error={rowError?.message ?? fieldState.error?.message}
      helperText={hint}
      testId="wa-safety-keywords"
    />
  );
}

/** The line added under bulk messages. */
export function FooterField({ label, hint }: Readonly<{ label: string; hint: string }>) {
  const { control } = useFormContext<WaSafetyFormValues>();
  const { field, fieldState } = useController({ control, name: 'opt_out_footer' });
  return (
    <TextField
      size="small"
      fullWidth
      label={label}
      {...field}
      error={!!fieldState.error}
      helperText={fieldState.error?.message ?? hint}
      slotProps={{ htmlInput: { 'data-testid': 'wa-safety-footer' } }}
    />
  );
}
