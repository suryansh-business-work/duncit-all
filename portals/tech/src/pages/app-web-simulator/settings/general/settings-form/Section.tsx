import type { ReactNode } from 'react';
import type { Control, Path } from 'react-hook-form';
import { Grid } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { SectionCard } from '@duncit/ui';
import { Cell } from '../../forms/FormGrid';
import { BOUNDS, type SettingsForm } from './settings.types';

export interface SectionProps {
  control: Control<SettingsForm>;
}

/** A titled group of settings. */
export function Section({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <Grid size={12}>
      <SectionCard title={title}>
        <Grid container spacing={2}>
          {children}
        </Grid>
      </SectionCard>
    </Grid>
  );
}

interface NumberFieldProps extends SectionProps {
  name: Path<SettingsForm>;
  /** Which of the server's bounds the box keeps to. */
  bound: keyof typeof BOUNDS;
  label: string;
  hint?: string;
}

/** A whole number between the server's own bounds. */
export function NumberField({ control, name, bound, label, hint }: Readonly<NumberFieldProps>) {
  const [min, max] = BOUNDS[bound];
  return (
    <Cell>
      <RhfTextField control={control} name={name} type="number" label={label} hint={hint} slotProps={{ htmlInput: { min, max } }} />
    </Cell>
  );
}
