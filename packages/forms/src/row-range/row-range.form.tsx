import { useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';

import { makeRowRangeSchema, rowRangeDefaults, toRowRange, type RowRangeValues } from '../schemas/row-range';
import type { RowRangeFormProps } from './row-range.types';

const FIELDS = [
  { name: 'from', labelKey: 'shell.rowRange.from' },
  { name: 'to', labelKey: 'shell.rowRange.to' },
] as const;

/** The first and last row of the rows to act on. */
export default function RowRangeForm({ formId, total, t, onSubmit }: Readonly<RowRangeFormProps>) {
  const schema = useMemo(() => makeRowRangeSchema(t, total), [t, total]);
  const { control, handleSubmit } = useForm<RowRangeValues>({ resolver: zodResolver(schema), defaultValues: rowRangeDefaults });

  return (
    <form id={formId} onSubmit={handleSubmit((values) => onSubmit(toRowRange(values)))} noValidate data-testid="row-range-form">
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
                slotProps={{ htmlInput: { inputMode: 'numeric', 'data-testid': `row-range-${name}` } }}
              />
            )}
          />
        ))}
      </Stack>
    </form>
  );
}
