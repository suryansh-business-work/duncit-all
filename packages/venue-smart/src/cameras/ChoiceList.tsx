import { FormControlLabel, FormLabel, Radio, RadioGroup, Stack, Typography } from '@mui/material';
import { radii } from '@duncit/auth-tokens';
import { onPhone } from '../common/phone';
import type { ChoiceOption } from './cameraCopy';

interface Props<V extends string> {
  label: string;
  options: readonly ChoiceOption<V>[];
  /** The picked value, or null while nothing is picked. */
  value: string | null;
  onChange: (value: V) => void;
  testId: string;
}

/** A labelled radio list, each choice with its one-line hint; at phone width each is a card, the picked one outlined. */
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
            sx={onPhone({ m: 0, mb: 1, py: 1, pr: 1.5, borderRadius: `${radii.xl}px`, bgcolor: 'background.paper', border: 2, borderColor: option.value === value ? 'primary.main' : 'transparent' })}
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
