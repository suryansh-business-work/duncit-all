import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form';
import { TextField } from '@mui/material';

interface Props<T extends FieldValues> {
  control: Control<T>;
  name: Path<T>;
  label: string;
  hint?: string;
  min?: number;
  max?: number;
  step?: number;
  required?: boolean;
  disabled?: boolean;
  testId?: string;
}

/**
 * A number in a react-hook-form form. An empty box is NaN — which the schema
 * reports — rather than a silent 0.
 */
export default function NumberField<T extends FieldValues>({ control, name, label, hint, min, max, step, required, disabled, testId }: Readonly<Props<T>>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { ref, value, onChange, ...field }, fieldState }) => (
        <TextField
          {...field}
          inputRef={ref}
          type="number"
          size="small"
          fullWidth
          required={required}
          disabled={disabled}
          label={label}
          value={typeof value === 'number' && !Number.isNaN(value) ? value : ''}
          onChange={(event) => onChange(event.target.value === '' ? Number.NaN : Number(event.target.value))}
          error={Boolean(fieldState.error)}
          helperText={fieldState.error?.message ?? hint ?? ' '}
          slotProps={{ htmlInput: { min, max, step, 'data-testid': testId } }}
        />
      )}
    />
  );
}
