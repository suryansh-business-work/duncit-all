import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form';
import { DateTimePicker } from '@mui/x-date-pickers/DateTimePicker';

interface Props<T extends FieldValues> {
  control: Control<T>;
  name: Path<T>;
  label: string;
}

/** A from/to moment for a filter, shown and typed in the configured format; cleared means none. */
export default function DateTimeField<T extends FieldValues>({ control, name, label }: Readonly<Props<T>>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <DateTimePicker
          label={label}
          value={field.value ?? null}
          onChange={field.onChange}
          slotProps={{
            field: { clearable: true },
            textField: { fullWidth: true, size: 'small', name, onBlur: field.onBlur, error: !!fieldState.error, helperText: fieldState.error?.message },
          }}
        />
      )}
    />
  );
}
