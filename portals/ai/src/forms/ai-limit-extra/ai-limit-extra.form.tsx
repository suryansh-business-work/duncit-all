import { useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { aiLimitExtraDefaults, buildAiLimitExtraSchema, type AiLimitExtraFormProps, type AiLimitExtraValues } from './ai-limit-extra.types';

type ExtraResolver = Resolver<AiLimitExtraValues, unknown, AiLimitExtraValues>;

/** Extra usage for the current period only (RHF + Zod). */
export default function AiLimitExtraForm({ formId, onSubmit }: Readonly<AiLimitExtraFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => buildAiLimitExtraSchema(t), [t]);
  const { control, handleSubmit } = useForm<AiLimitExtraValues, unknown, AiLimitExtraValues>({
    defaultValues: aiLimitExtraDefaults,
    resolver: zodResolver(schema) as unknown as ExtraResolver,
    mode: 'onTouched',
  });
  return (
    <Stack
      component="form"
      id={formId}
      noValidate
      onSubmit={handleSubmit(({ amount, note }) => onSubmit({ amount_usd: Number(amount), note }))}
      spacing={1}
      sx={{ pt: 1 }}
      data-testid="ai-limit-extra-form"
    >
      <RhfTextField control={control} name="amount" label={t('ai.limits.form.extra')} hint={t('ai.limits.form.extraHint')} slotProps={{ htmlInput: { inputMode: 'decimal' } }} />
      <RhfTextField control={control} name="note" label={t('ai.limits.form.note')} hint={t('ai.limits.form.noteHint')} />
    </Stack>
  );
}
