import { Controller, type Control } from 'react-hook-form';
import { TextField } from '@mui/material';
import type { NearbySettingsValues } from './settings.types';

interface Props {
  control: Control<NearbySettingsValues>;
  name: 'every_days' | 'target_hosts' | 'target_venues' | 'target_users';
  label: string;
  limits: Readonly<{ min: number; max: number }>;
  testId: string;
  /** What the number sets, shown while it has no error. */
  hint?: string;
}

/** A whole number of the settings form. An emptied box is "not a number", which the schema refuses with its own message. */
export default function NumberField({ control, name, label, limits, testId, hint }: Readonly<Props>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { ref, value, onChange, ...field }, fieldState: { error } }) => (
        <TextField
          {...field}
          inputRef={ref}
          size="small"
          type="number"
          label={label}
          value={Number.isNaN(value) ? '' : value}
          onChange={(event) => onChange(event.target.value === '' ? Number.NaN : Number(event.target.value))}
          error={Boolean(error)}
          helperText={error?.message ?? hint}
          slotProps={{ htmlInput: { ...limits, step: 1, 'data-testid': testId } }}
        />
      )}
    />
  );
}
