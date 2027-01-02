import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form';
import { Box, Chip, FormHelperText, Stack, Typography } from '@mui/material';
import { layout } from '@duncit/auth-tokens';

interface Props<T extends FieldValues, TOut> {
  control: Control<T, unknown, TOut>;
  name: Path<T>;
  label: string;
  options: readonly { value: string; label: string }[];
}

const CHIP = { height: layout.touchTargetIos, fontWeight: 600 } as const;

/** One choice out of a few, as a row of chips — the hub's stand-in for a short select. */
export default function ChipChoiceField<T extends FieldValues, TOut = T>({ control, name, label, options }: Readonly<Props<T, TOut>>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Box>
          <Typography variant="subtitle2" component="p" sx={{ mb: 1 }}>
            {label}
          </Typography>
          <Stack direction="row" spacing={1} useFlexGap role="group" aria-label={label} sx={{ flexWrap: 'wrap' }}>
            {options.map((option) => {
              const selected = String(field.value) === option.value;
              return <Chip key={option.value} label={option.label} color={selected ? 'primary' : 'default'} aria-pressed={selected} onClick={() => field.onChange(option.value)} sx={CHIP} />;
            })}
          </Stack>
          {fieldState.error && <FormHelperText error>{fieldState.error.message}</FormHelperText>}
        </Box>
      )}
    />
  );
}
