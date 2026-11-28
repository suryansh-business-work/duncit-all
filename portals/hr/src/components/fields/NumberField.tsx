import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form';
import { TextField } from '@mui/material';

interface Props<T extends FieldValues, O> {
  control: Control<T, unknown, O>;
  name: Path<T>;
  label: string;
  hint?: string;
  required?: boolean;
  /** Whole numbers bring up the numeric keypad; otherwise the decimal one. */
  whole?: boolean;
  step?: number;
  testId?: string;
}

/**
 * A number held as a NUMBER in the form, for the shared `@duncit/forms` HR
 * schemas (they read `z.number()`). An emptied box is NaN, which those schemas
 * answer with their own "Enter a number" message rather than a silent zero.
 */
export default function NumberField<T extends FieldValues, O = T>({ control, name, label, hint, required, whole, step, testId }: Readonly<Props<T, O>>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { ref, value, onChange, onBlur }, fieldState }) => (
        <TextField
          type="number"
          label={label}
          required={required}
          fullWidth
          inputRef={ref}
          value={typeof value === 'number' && Number.isFinite(value) ? value : ''}
          onChange={(event) => onChange(event.target.value === '' ? Number.NaN : Number(event.target.value))}
          onBlur={onBlur}
          error={!!fieldState.error}
          helperText={fieldState.error?.message ?? hint ?? ' '}
          slotProps={{ htmlInput: { step, inputMode: whole ? 'numeric' : 'decimal', 'data-testid': testId } }}
        />
      )}
    />
  );
}
