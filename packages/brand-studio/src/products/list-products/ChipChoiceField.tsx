import { useId } from 'react';
import { Chip, FormControl, FormHelperText, FormLabel, Stack } from '@mui/material';
import { Controller, type Control } from 'react-hook-form';
import type { ProductListingValues } from './list-products.types';

interface Props {
  control: Control<ProductListingValues>;
  name: 'tax_percent' | 'package_type';
  label: string;
  hint?: string;
  required?: boolean;
  options: readonly { value: string | number; label: string }[];
}

/** One pick as a wrap of chips, for the app layout. Native twin: ChipSelectField. */
export default function ChipChoiceField({ control, name, label, hint, required, options }: Readonly<Props>) {
  const labelId = useId();
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <FormControl error={Boolean(fieldState.error)} required={required}>
          <FormLabel id={labelId}>{label}</FormLabel>
          {hint && <FormHelperText sx={{ mx: 0 }}>{hint}</FormHelperText>}
          <Stack direction="row" useFlexGap role="radiogroup" aria-labelledby={labelId} sx={{ flexWrap: 'wrap', gap: 1, mt: 1 }}>
            {options.map((option) => (
              <Chip
                key={option.value}
                label={option.label}
                role="radio"
                aria-checked={field.value === option.value}
                color={field.value === option.value ? 'primary' : 'default'}
                onClick={() => field.onChange(option.value)}
              />
            ))}
          </Stack>
          {fieldState.error && <FormHelperText sx={{ mx: 0 }}>{fieldState.error.message}</FormHelperText>}
        </FormControl>
      )}
    />
  );
}
