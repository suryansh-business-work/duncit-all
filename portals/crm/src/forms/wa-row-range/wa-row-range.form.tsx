import { useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack, TextField } from '@mui/material';
import { makeWaRowRangeSchema, toWaRowRange, waRowRangeDefaults, type WaRowRangeValues } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/shell';
import type { WaRowRangeFormProps } from './wa-row-range.types';

const FIELDS = [
  { name: 'from', labelKey: 'crmWaLeads.rows.from' },
  { name: 'to', labelKey: 'crmWaLeads.rows.to' },
] as const;

/** The first and last row of the rows to act on. */
export default function WaRowRangeForm({ formId, total, onSubmit }: Readonly<WaRowRangeFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeWaRowRangeSchema(t, total), [t, total]);
  const { control, handleSubmit } = useForm<WaRowRangeValues>({ resolver: zodResolver(schema), defaultValues: waRowRangeDefaults });

  return (
    <form id={formId} onSubmit={handleSubmit((values) => onSubmit(toWaRowRange(values)))} noValidate data-testid="wa-row-range-form">
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
        {FIELDS.map(({ name, labelKey }) => (
          <Controller
            key={name}
            name={name}
            control={control}
            render={({ field, fieldState }) => (
              <TextField
                {...field}
                required
                fullWidth
                size="small"
                label={t(labelKey)}
                error={!!fieldState.error}
                helperText={fieldState.error?.message ?? ' '}
                slotProps={{ htmlInput: { inputMode: 'numeric', 'data-testid': `wa-row-${name}` } }}
              />
            )}
          />
        ))}
      </Stack>
    </form>
  );
}
