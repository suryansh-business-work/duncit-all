import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  aiLimitRequestDefaults,
  makeAiLimitRequestSchema,
  toAiLimitRequestInput,
  type AiLimitRequestValues,
} from '@duncit/forms/schemas';

import { requestMoreAiUsage } from '@/hooks/useAiUsage';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import { formResolver } from '@/utils/form-resolver';

/** The "request more AI usage" form's state: the shared schema, and the send. */
export function useAiRequestForm(onSent: () => void) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeAiLimitRequestSchema(t), [t]);
  const [failure, setFailure] = useState('');
  const { control, handleSubmit, formState } = useForm<
    AiLimitRequestValues,
    unknown,
    AiLimitRequestValues
  >({
    resolver: formResolver<AiLimitRequestValues>(schema),
    defaultValues: aiLimitRequestDefaults,
  });

  const submit = handleSubmit(async (values) => {
    setFailure('');
    try {
      await requestMoreAiUsage(toAiLimitRequestInput(values));
      onSent();
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      setFailure(message || t('aiLimits.request.failed'));
    }
  });

  return {
    control,
    failure,
    sending: formState.isSubmitting,
    send: () => fireAndForget(submit()),
  };
}
