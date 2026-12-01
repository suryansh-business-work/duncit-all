import { Controller, type Control, type FieldPath, type FieldValues } from 'react-hook-form';
import { Autocomplete, TextField } from '@mui/material';

/** What is wrong with the list, or with the first of its entries. */
function firstMessage(error: unknown): string | undefined {
  if (Array.isArray(error)) return error.map(firstMessage).find(Boolean);
  return (error as { message?: string } | undefined)?.message;
}

interface ChipsProps<T extends FieldValues, TOut> {
  control: Control<T, unknown, TOut>;
  name: FieldPath<T>;
  label: string;
  hint?: string;
  disabled?: boolean;
}

/** A `string[]` field typed as chips: Enter adds one, and nothing is added twice. */
export function RhfChips<T extends FieldValues, TOut = T>({ control, name, label, hint, disabled }: Readonly<ChipsProps<T, TOut>>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { value, onChange, onBlur, ref }, fieldState }) => (
        <Autocomplete<string, true, false, true>
          multiple
          freeSolo
          autoSelect
          options={[]}
          value={value as string[]}
          disabled={disabled}
          onChange={(_event, next) => onChange([...new Set(next.map((entry) => entry.trim()).filter(Boolean))])}
          onBlur={onBlur}
          renderInput={(params) => <TextField {...params} inputRef={ref} label={label} error={!!fieldState.error} helperText={firstMessage(fieldState.error) ?? hint ?? ' '} />}
        />
      )}
    />
  );
}
