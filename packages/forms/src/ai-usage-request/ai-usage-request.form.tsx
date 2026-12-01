import { useMemo, useState } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import RhfTextField from '../RhfTextField';
import { aiLimitRequestDefaults, makeAiLimitRequestSchema, toAiLimitRequestInput, type AiLimitRequestValues } from '../schemas/ai-limit-request';
import type { AiUsageRequestFormProps } from './ai-usage-request.types';

/**
 * Asking the admins for more AI usage (RHF + Zod): how much, and what for. One
 * copy for mWeb and every portal; native draws the same schema in Tamagui.
 */
export default function AiUsageRequestForm({ t, onSubmit, onCancel, onSent, errorText }: Readonly<AiUsageRequestFormProps>) {
  const schema = useMemo(() => makeAiLimitRequestSchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<AiLimitRequestValues>({
    resolver: zodResolver(schema) as unknown as Resolver<AiLimitRequestValues>,
    defaultValues: aiLimitRequestDefaults,
  });
  const [failure, setFailure] = useState('');

  const submit = handleSubmit(async (values) => {
    setFailure('');
    try {
      await onSubmit(toAiLimitRequestInput(values));
      onSent();
    } catch (error) {
      setFailure(errorText(error) || t('aiLimits.request.failed'));
    }
  });

  return (
    <Stack component="form" onSubmit={submit} noValidate spacing={1} data-testid="ai-request-form">
      <Typography variant="body2" sx={{ color: 'text.secondary', pb: 1 }}>
        {t('aiLimits.request.intro')}
      </Typography>
      <RhfTextField
        control={control}
        name="amount"
        label={t('aiLimits.request.amount')}
        slotProps={{ htmlInput: { inputMode: 'decimal', 'data-testid': 'ai-request-amount' } }}
      />
      <RhfTextField
        control={control}
        name="reason"
        label={t('aiLimits.request.reason')}
        hint={t('aiLimits.request.reasonHint')}
        multiline
        minRows={3}
        slotProps={{ htmlInput: { 'data-testid': 'ai-request-reason' } }}
      />
      {failure && (
        <Alert severity="error" data-testid="ai-request-error">
          {failure}
        </Alert>
      )}
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end', pt: 1 }}>
        <DuncitButton onClick={onCancel} disabled={formState.isSubmitting} data-testid="ai-request-cancel">
          {t('aiLimits.request.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" loading={formState.isSubmitting} data-testid="ai-request-send">
          {t('aiLimits.request.send')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
