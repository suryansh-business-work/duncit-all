import { Checkbox, FormControl, FormControlLabel, FormGroup, FormHelperText, FormLabel } from '@mui/material';

interface Props {
  id: string;
  label: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  value: readonly string[];
  onChange: (next: string[]) => void;
  error?: string;
  hint?: string;
}

/** A labelled group of checkboxes that edits a list of values — scopes, events. */
export default function CheckList({ id, label, options, value, onChange, error, hint }: Readonly<Props>) {
  const toggle = (option: string, checked: boolean) => {
    onChange(checked ? [...value, option] : value.filter((item) => item !== option));
  };
  return (
    <FormControl component="fieldset" error={Boolean(error)} variant="standard">
      <FormLabel component="legend" id={`${id}-label`}>
        {label}
      </FormLabel>
      <FormGroup aria-labelledby={`${id}-label`}>
        {options.map((option) => (
          <FormControlLabel
            key={option.value}
            label={option.label}
            control={
              <Checkbox
                checked={value.includes(option.value)}
                onChange={(event) => toggle(option.value, event.target.checked)}
                slotProps={{ input: { 'data-testid': `${id}-${option.value}` } as Record<string, string> }}
              />
            }
          />
        ))}
      </FormGroup>
      {(error ?? hint) && <FormHelperText>{error ?? hint}</FormHelperText>}
    </FormControl>
  );
}
