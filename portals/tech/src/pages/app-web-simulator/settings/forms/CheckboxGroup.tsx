import { useId } from 'react';
import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form';
import { Checkbox, Chip, FormControl, FormControlLabel, FormGroup, FormHelperText, FormLabel, Stack } from '@mui/material';

export interface CheckboxOption {
  value: string;
  label: string;
  hint: string;
  /** A short mark beside the label, such as "People only". */
  mark?: string;
}

interface Props<T extends FieldValues> {
  control: Control<T, unknown, T>;
  /** A `string[]` field; several groups may share it, each owning its own values. */
  name: Path<T>;
  legend: string;
  options: readonly CheckboxOption[];
}

/** A titled group of checkboxes over a list of values. */
export default function CheckboxGroup<T extends FieldValues>({ control, name, legend, options }: Readonly<Props<T>>) {
  const id = useId();
  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { value, onChange, onBlur } }) => {
        const held = value as string[];
        return (
          <FormControl component="fieldset" fullWidth>
            <FormLabel component="legend">{legend}</FormLabel>
            <FormGroup>
              {options.map((option) => (
                <Stack key={option.value}>
                  <FormControlLabel
                    control={
                      <Checkbox
                        size="small"
                        checked={held.includes(option.value)}
                        onBlur={onBlur}
                        onChange={(event) =>
                          onChange(event.target.checked ? [...held, option.value] : held.filter((entry) => entry !== option.value))
                        }
                        slotProps={{ input: { 'aria-describedby': `${id}-${option.value}` } }}
                      />
                    }
                    label={
                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                        <span>{option.label}</span>
                        {option.mark && <Chip size="small" variant="outlined" label={option.mark} />}
                      </Stack>
                    }
                  />
                  <FormHelperText id={`${id}-${option.value}`} sx={{ mt: -0.5, ml: 4 }}>
                    {option.hint}
                  </FormHelperText>
                </Stack>
              ))}
            </FormGroup>
          </FormControl>
        );
      }}
    />
  );
}
