import { useId } from 'react';
import { Chip, Stack, Typography } from '@mui/material';
import { spacing } from '@duncit/auth-tokens';

interface Props<T extends string> {
  label: string;
  options: readonly Readonly<{ value: T; label: string }>[];
  value: T;
  onChange: (value: T) => void;
  testId: string;
}

/** One pick out of a few, as the app draws it at phone width: a name over a row of pills, the picked one filled. */
export default function ChoiceChips<T extends string>({ label, options, value, onChange, testId }: Readonly<Props<T>>) {
  const labelId = useId();
  return (
    <Stack spacing={`${spacing.sm}px`} role="group" aria-labelledby={labelId} data-testid={testId}>
      <Typography id={labelId} variant="subtitle2">
        {label}
      </Typography>
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: `${spacing.sm}px` }}>
        {options.map((option) => {
          const picked = option.value === value;
          return (
            <Chip
              key={option.value}
              label={option.label}
              color={picked ? 'primary' : 'default'}
              variant={picked ? 'filled' : 'outlined'}
              aria-pressed={picked}
              onClick={() => onChange(option.value)}
              data-testid={`${testId}-${option.value}`}
            />
          );
        })}
      </Stack>
    </Stack>
  );
}
