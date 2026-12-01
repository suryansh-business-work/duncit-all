import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Text } from 'tamagui';

import { FormDialog } from '@/components/email-templates/FormDialog';
import { TextField } from '@/components/TextField';
import { CrmAppRequestMoreAiUsageDocument } from '@/graphql/aiUsage';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { errorMessage } from '@/utils/errors';
import { formResolver } from '@/utils/form-resolver';
import {
  aiLimitRequestDefaults,
  makeAiLimitRequestSchema,
  toAiLimitRequestInput,
  type AiLimitRequestValues,
  type AiUsageRequestFormProps,
} from './ai-usage-request.types';

/**
 * "Request more AI usage": how much, and what for — the CRM portal's request
 * form on a phone (same schema, same operation). Mounted only while open.
 */
export function AiUsageRequestForm({ onSent, onCancel }: Readonly<AiUsageRequestFormProps>) {
  const { t } = useTranslation();
  const resolver = useMemo(
    () => formResolver<AiLimitRequestValues>(makeAiLimitRequestSchema(t)),
    [t],
  );
  const { control, handleSubmit, formState } = useForm({
    defaultValues: aiLimitRequestDefaults,
    resolver,
  });
  const [error, setError] = useState<string | null>(null);

  const send = async (values: AiLimitRequestValues) => {
    setError(null);
    try {
      await gqlRequest(CrmAppRequestMoreAiUsageDocument, { input: toAiLimitRequestInput(values) });
      onSent();
    } catch (err) {
      setError(errorMessage(err, t('aiLimits.request.failed')));
    }
  };

  return (
    <FormDialog
      open
      title={t('aiLimits.request.title')}
      submitLabel={t('aiLimits.request.send')}
      cancelLabel={t('aiLimits.request.cancel')}
      busy={formState.isSubmitting}
      error={error}
      onSubmit={handleSubmit(send)}
      onCancel={onCancel}
      testID="ai-request-dialog"
    >
      <Text color="$muted">{t('aiLimits.request.intro')}</Text>
      <TextField
        control={control}
        name="amount"
        label={t('aiLimits.request.amount')}
        keyboardType="number-pad"
        testID="ai-request-amount"
      />
      <TextField
        control={control}
        name="reason"
        label={t('aiLimits.request.reason')}
        hint={t('aiLimits.request.reasonHint')}
        multiline
        testID="ai-request-reason"
      />
    </FormDialog>
  );
}
