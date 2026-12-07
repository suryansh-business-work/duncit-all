import { Controller, useFormContext } from 'react-hook-form';
import { MenuItem, TextField } from '@mui/material';

interface Props {
  name: string;
  label: string;
  options: string[];
  hint?: string;
  required?: boolean;
  allowEmpty?: boolean;
  /** Options shown but not pickable (a lead's stages before its own). */
  disabledOptions?: readonly string[];
}

/** Single-select dropdown bound to react-hook-form. */
export default function SelectField({ name, label, options, hint, required, allowEmpty = true, disabledOptions = [] }: Readonly<Props>) {
  const { control } = useFormContext();
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <TextField
          select
          fullWidth
          size="small"
          label={label}
          required={required}
          {...field}
          value={field.value ?? ''}
          error={!!fieldState.error}
          helperText={fieldState.error?.message ?? hint ?? ' '}
        >
          {allowEmpty && (
            <MenuItem value="">
              <em>None</em>
            </MenuItem>
          )}
          {options.map((option) => (
            <MenuItem key={option} value={option} disabled={disabledOptions.includes(option)}>
              {option}
            </MenuItem>
          ))}
        </TextField>
      )}
    />
  );
}
