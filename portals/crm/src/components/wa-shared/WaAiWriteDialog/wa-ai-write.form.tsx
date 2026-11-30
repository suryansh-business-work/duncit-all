import { useMemo, type SyntheticEvent } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack, TextField } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { DuncitButton } from '@duncit/buttons';
import { makeWaAiMessageSchema, waAiMessageDefaults, type WaAiMessageValues } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/shell';
import type { WaAiWriteFormProps } from './wa-ai-write.types';

/** What the message is for, its tone and its language. */
export default function WaAiWriteForm({ busy, again, onSubmit }: Readonly<WaAiWriteFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeWaAiMessageSchema(t), [t]);
  const { control, handleSubmit } = useForm<WaAiMessageValues>({ resolver: zodResolver(schema), defaultValues: waAiMessageDefaults });

  // The dialog can be opened from inside another form; its submit must not reach that one.
  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.stopPropagation();
    return handleSubmit(onSubmit)(event);
  };

  return (
    <form onSubmit={submit} noValidate data-testid="wa-ai-write-form">
      <Stack spacing={1.5}>
        <Controller
          name="goal"
          control={control}
          render={({ field, fieldState }) => (
            <TextField
              {...field}
              required
              fullWidth
              multiline
              minRows={2}
              size="small"
              label={t('crmWaGen.ai.goal')}
              error={!!fieldState.error}
              helperText={fieldState.error?.message ?? t('crmWaGen.ai.goalHint')}
              slotProps={{ htmlInput: { 'data-testid': 'wa-ai-goal' } }}
            />
          )}
        />
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
          <Controller
            name="tone"
            control={control}
            render={({ field, fieldState }) => (
              <TextField {...field} fullWidth size="small" label={t('crmWaGen.ai.tone')} error={!!fieldState.error} helperText={fieldState.error?.message ?? ' '} />
            )}
          />
          <Controller
            name="language"
            control={control}
            render={({ field, fieldState }) => (
              <TextField {...field} fullWidth size="small" label={t('crmWaGen.ai.language')} error={!!fieldState.error} helperText={fieldState.error?.message ?? ' '} />
            )}
          />
        </Stack>
        <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
          <DuncitButton type="submit" variant={again ? 'outlined' : 'contained'} startIcon={<AutoAwesomeIcon />} loading={busy} data-testid="wa-ai-submit">
            {again ? t('crmWaGen.ai.writeAgain') : t('crmWaGen.ai.write')}
          </DuncitButton>
        </Stack>
      </Stack>
    </form>
  );
}
