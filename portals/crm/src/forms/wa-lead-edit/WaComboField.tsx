import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form';
import { Autocomplete, TextField } from '@mui/material';

interface Props<T extends FieldValues> {
  control: Control<T>;
  name: Path<T>;
  label: string;
  hint?: string;
  /** Values already in use, offered while typing; any other text is kept too. */
  suggestions: readonly string[];
  disabled?: boolean;
}

/** A text field that offers the values already used on other leads. */
export default function WaComboField<T extends FieldValues>({ control, name, label, hint, suggestions, disabled }: Readonly<Props<T>>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Autocomplete
          freeSolo
          fullWidth
          disabled={disabled}
          options={[...suggestions]}
          inputValue={(field.value as string) ?? ''}
          // MUI also reports its own resets here, which would empty a field the person never touched.
          onInputChange={(_, next, reason) => {
            if (reason !== 'reset') field.onChange(next);
          }}
          onBlur={field.onBlur}
          renderInput={(params) => (
            <TextField
              {...params}
              inputRef={field.ref}
              size="small"
              label={label}
              error={!!fieldState.error}
              helperText={fieldState.error?.message ?? hint ?? ' '}
            />
          )}
        />
      )}
    />
  );
}
