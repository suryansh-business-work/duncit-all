import { useMemo } from 'react';
import { useForm, useWatch, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { aiLimitInitial, buildAiLimitSchema, toLimitValues, type AiLimitFormProps, type AiLimitFormValues } from './ai-limit.types';

type LimitResolver = Resolver<AiLimitFormValues, unknown, AiLimitFormValues>;

/** One allowance's limit (RHF + Zod): the default, an amount in USD and/or tokens, or no limit. */
export default function AiLimitForm({ formId, row, onSubmit }: Readonly<AiLimitFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => buildAiLimitSchema(t), [t]);
  const { control, handleSubmit } = useForm<AiLimitFormValues, unknown, AiLimitFormValues>({
    defaultValues: aiLimitInitial(row),
    resolver: zodResolver(schema) as unknown as LimitResolver,
    mode: 'onTouched',
  });
  const mode = useWatch({ control, name: 'mode' });
  return (
    <Stack component="form" id={formId} noValidate onSubmit={handleSubmit((values) => onSubmit(toLimitValues(values)))} spacing={1} sx={{ pt: 1 }} data-testid="ai-limit-form">
      <RhfSelect
        control={control}
        name="mode"
        label={t('ai.limits.form.mode')}
        hint={t('ai.limits.form.modeHint')}
        options={[
          { value: 'DEFAULT', label: t('ai.limits.form.modeDefault') },
          { value: 'CUSTOM', label: t('ai.limits.form.modeCustom') },
          { value: 'UNLIMITED', label: t('ai.limits.form.modeUnlimited') },
        ]}
      />
      {mode === 'CUSTOM' && (
        <>
          <RhfTextField control={control} name="limit_usd" label={t('ai.limits.form.usd')} hint={t('ai.limits.form.usdHint')} slotProps={{ htmlInput: { inputMode: 'decimal' } }} />
          <RhfTextField control={control} name="limit_tokens" label={t('ai.limits.form.tokens')} hint={t('ai.limits.form.tokensHint')} slotProps={{ htmlInput: { inputMode: 'numeric' } }} />
        </>
      )}
      <RhfTextField control={control} name="note" label={t('ai.limits.form.note')} hint={t('ai.limits.form.noteHint')} />
    </Stack>
  );
}
