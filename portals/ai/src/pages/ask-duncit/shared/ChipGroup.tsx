import { Chip, FormHelperText, Stack, Typography } from '@mui/material';

interface Props {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  options: ReadonlyArray<{ key: string; label: string }>;
  value: readonly string[];
  disabled?: boolean;
  onChange: (next: string[]) => void;
}

/** Several choices as a labelled row of toggles. */
export default function ChipGroup({ id, label, hint, error, options, value, disabled, onChange }: Readonly<Props>) {
  const toggle = (key: string) => onChange(value.includes(key) ? value.filter((k) => k !== key) : [...value, key]);
  const help = error ?? hint;
  return (
    <Stack sx={{ gap: 0.75 }}>
      <Typography id={id} variant="subtitle2" sx={{ color: 'text.secondary' }}>
        {label}
      </Typography>
      <Stack direction="row" role="group" aria-labelledby={id} aria-describedby={help ? `${id}-help` : undefined} sx={{ flexWrap: 'wrap', gap: 0.75 }}>
        {options.map((option) => {
          const on = value.includes(option.key);
          return <Chip key={option.key} label={option.label} color={on ? 'primary' : 'default'} aria-pressed={on} disabled={disabled} onClick={() => toggle(option.key)} />;
        })}
      </Stack>
      {help && (
        <FormHelperText id={`${id}-help`} error={Boolean(error)} sx={{ m: 0 }}>
          {help}
        </FormHelperText>
      )}
    </Stack>
  );
}
