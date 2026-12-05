import { Controller, useFormContext } from 'react-hook-form';
import { TextField } from '@mui/material';
import type { LeadStagesFormValues } from '../lead-stages.types';

interface Props {
  index: number;
  name: 'probability' | 'target_days';
  label: string;
  hint: string;
  min: number;
  max: number;
  testId: string;
}

/** A whole-number stage field that may be left blank (blank is null, not 0). */
export default function StageNumberField({ index, name, label, hint, min, max, testId }: Readonly<Props>) {
  const { control } = useFormContext<LeadStagesFormValues>();
  return (
    <Controller
      control={control}
      name={`stages.${index}.${name}`}
      render={({ field, fieldState }) => (
        <TextField
          type="number"
          size="small"
          fullWidth
          label={label}
          name={field.name}
          inputRef={field.ref}
          value={field.value ?? ''}
          onBlur={field.onBlur}
          onChange={(event) => field.onChange(event.target.value === '' ? null : Number(event.target.value))}
          error={Boolean(fieldState.error)}
          helperText={fieldState.error?.message ?? hint}
          slotProps={{ htmlInput: { min, max, step: 1, inputMode: 'numeric', 'data-testid': testId } }}
        />
      )}
    />
  );
}
