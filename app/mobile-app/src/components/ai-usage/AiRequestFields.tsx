import type { Control } from 'react-hook-form';
import { Text, YStack } from 'tamagui';
import { AI_REQUEST_BOUNDS } from '@duncit/utils';
import type { AiLimitRequestValues } from '@duncit/forms/schemas';

import { FormTextField } from '@/components/FormTextField';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  control: Control<AiLimitRequestValues>;
  failure: string;
}

/** How much more, and what for. Tamagui twin of the MUI request form's fields. */
export function AiRequestFields({ control, failure }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <YStack gap={12} testID="ai-request-form">
      <Text fontSize={14} color="$muted">
        {t('aiLimits.request.intro')}
      </Text>
      <FormTextField
        control={control}
        name="amount"
        label={t('aiLimits.request.amount')}
        keyboardType="decimal-pad"
      />
      <FormTextField
        control={control}
        name="reason"
        label={t('aiLimits.request.reason')}
        hint={t('aiLimits.request.reasonHint')}
        maxLength={AI_REQUEST_BOUNDS.reasonMax}
        multiline
      />
      {failure ? (
        <Text testID="ai-request-error" role="alert" fontSize={12.5} color="$danger">
          {failure}
        </Text>
      ) : null}
    </YStack>
  );
}
