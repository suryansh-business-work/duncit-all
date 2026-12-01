import { useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack, TextField } from '@mui/material';
import TaskAltIcon from '@mui/icons-material/TaskAlt';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { waResolveLogSchema } from './wa-resolve-log.schema';
import type { WaResolveLogFormProps, WaResolveLogFormValues } from './wa-resolve-log.types';

/** Marks one or more gateway logs as handled, with an optional note for the next person. */
export default function WaResolveLogForm({ count, busy, error, onSubmit }: Readonly<WaResolveLogFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => waResolveLogSchema(t), [t]);
  const { control, handleSubmit } = useForm<WaResolveLogFormValues>({ resolver: zodResolver(schema), defaultValues: { note: '' } });

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate data-testid="wa-resolve-log-form">
      <Stack spacing={1.5}>
        {error ? <Alert severity="error">{error}</Alert> : null}
        <Controller
          name="note"
          control={control}
          render={({ field, fieldState }) => (
            <TextField
              {...field}
              fullWidth
              multiline
              minRows={2}
              size="small"
              label={t('crmWaGen.logs.resolveNote')}
              error={!!fieldState.error}
              helperText={fieldState.error?.message ?? t('crmWaGen.logs.resolveNoteHint')}
              slotProps={{ htmlInput: { 'data-testid': 'wa-resolve-note' } }}
            />
          )}
        />
        <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
          <DuncitButton type="submit" variant="contained" startIcon={<TaskAltIcon />} loading={busy} disabled={count === 0} data-testid="wa-resolve-submit">
            {t('crmWaGen.logs.resolveMany', { count })}
          </DuncitButton>
        </Stack>
      </Stack>
    </form>
  );
}
