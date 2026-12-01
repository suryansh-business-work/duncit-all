import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { buildSafetySchema, safetyValues, type SafetyFormProps, type SafetyValues } from './safety.types';

/** What always waits for a person, and what no workflow may use (RHF + Zod). */
export default function SafetyForm({ settings, categories, busy, onSubmit }: Readonly<SafetyFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => buildSafetySchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<SafetyValues>({ values: safetyValues(settings), resolver: zodResolver(schema) });
  const listed = categories.map((category) => ({ value: category.key, label: category.label }));
  const missing = settings.always_ask_categories.filter((key) => !listed.some((option) => option.value === key)).map((key) => ({ value: key, label: key }));
  return (
    <Stack component="form" noValidate onSubmit={handleSubmit(onSubmit)} spacing={2} sx={{ maxWidth: 820 }} data-testid="workflow-safety-form">
      <RhfSelect control={control} name="always_ask_categories" multiple label={t('workflows.settings.alwaysAsk')} hint={t('workflows.settings.alwaysAskHint')} options={[...listed, ...missing]} />
      <RhfTextField control={control} name="blocked_tools" label={t('workflows.settings.blocked')} hint={t('workflows.settings.blockedHint')} multiline minRows={4} maxRows={16} />
      <DuncitButton type="submit" variant="contained" disabled={busy || !formState.isDirty} sx={{ alignSelf: 'flex-start' }}>
        {t('workflows.common.save')}
      </DuncitButton>
    </Stack>
  );
}
