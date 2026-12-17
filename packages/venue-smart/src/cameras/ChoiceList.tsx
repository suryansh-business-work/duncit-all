import { FormControlLabel, FormLabel, Radio, RadioGroup, Stack, Typography } from '@mui/material';
import type { ChoiceOption } from './cameraCopy';

interface Props<V extends string> {
  label: string;
  options: readonly ChoiceOption<V>[];
  /** The picked value, or null while nothing is picked. */
  value: string | null;
  onChange: (value: V) => void;
  testId: string;
}

/** A labelled radio list, each choice with its one-line hint. */
export default function ChoiceList<V extends string>({ label, options, value, onChange, testId }: Readonly<Props<V>>) {
  const labelId = `${testId}-label`;
  return (
    <Stack spacing={0.5} data-testid={testId}>
      <FormLabel id={labelId}>{label}</FormLabel>
      <RadioGroup aria-labelledby={labelId} value={value ?? ''}>
        {options.map((option) => (
          <FormControlLabel
            key={option.value}
            value={option.value}
            control={<Radio onChange={() => onChange(option.value)} />}
            label={
              <Stack>
                <Typography>{option.label}</Typography>
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                  {option.hint}
                </Typography>
              </Stack>
            }
          />
        ))}
      </RadioGroup>
    </Stack>
  );
}
