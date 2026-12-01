import { Autocomplete, TextField } from '@mui/material';
import { Controller, type Control, type FieldError, type FieldValues, type Path } from 'react-hook-form';
import { uniqueTexts } from './labels';

interface Props<T extends FieldValues> {
  control: Control<T, unknown, T>;
  /** A `string[]` field. */
  name: Path<T>;
  label: string;
  hint: string;
  /** Offered while typing; anything else can be typed too, unless `closed`. */
  options: readonly string[];
  /** Only the options can be picked. */
  closed?: boolean;
  /** How a typed text is kept; as it is when left out. */
  clean?: (text: string) => string;
  disabled?: boolean;
  testId: string;
}

/** The list's own error, or the first of its items' (react-hook-form gives an array field one error per item). */
function messageOf(error: FieldError | undefined): string | undefined {
  if (!error) return undefined;
  if (error.message) return error.message;
  return Object.values(error as unknown as Record<string, FieldError | undefined>).find((item) => item?.message)?.message;
}

const asIs = (text: string) => text;

/** Short texts as chips: pick one, or type it and press Enter. Each is kept once. */
export default function ChipsField<T extends FieldValues>({ control, name, label, hint, options, closed = false, clean = asIs, disabled, testId }: Readonly<Props<T>>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => {
        const message = messageOf(fieldState.error);
        return (
          <Autocomplete<string, true, false, boolean>
            multiple
            freeSolo={!closed}
            autoSelect={!closed}
            disabled={disabled}
            options={[...options]}
            filterSelectedOptions
            value={field.value as string[]}
            onChange={(_event, next) => field.onChange(uniqueTexts(next.map((item) => clean(item))))}
            onBlur={field.onBlur}
            data-testid={testId}
            renderInput={(params) => <TextField {...params} inputRef={field.ref} label={label} error={!!message} helperText={message ?? hint} />}
          />
        );
      }}
    />
  );
}
