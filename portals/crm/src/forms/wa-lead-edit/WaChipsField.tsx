import { Controller, type Control, type FieldError, type FieldValues, type Path } from 'react-hook-form';
import ChipsInput from '../../components/wa-shared/WaChipsField';

/** A list's own message, or that of its first wrong item. */
function chipsError(error: FieldError | undefined): string | undefined {
  if (!error) return undefined;
  if (error.message) return error.message;
  return Array.isArray(error) ? (error as (FieldError | undefined)[]).find(Boolean)?.message : undefined;
}

interface Props<T extends FieldValues> {
  control: Control<T>;
  name: Path<T>;
  label: string;
  hint?: string;
  /** Values already in use, offered while typing; any other text is kept too. */
  suggestions: readonly string[];
  disabled?: boolean;
}

/** A `string[]` field typed as chips, with its validation message. */
export default function WaChipsField<T extends FieldValues>({ control, name, label, hint, suggestions, disabled }: Readonly<Props<T>>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <ChipsInput
          label={label}
          helperText={hint}
          options={suggestions}
          disabled={disabled}
          value={(field.value as string[]) ?? []}
          onChange={field.onChange}
          onBlur={field.onBlur}
          inputRef={field.ref}
          error={chipsError(fieldState.error)}
        />
      )}
    />
  );
}
