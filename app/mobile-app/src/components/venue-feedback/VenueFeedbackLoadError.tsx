import { Text, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';

interface Props {
  testID: string;
  onRetry: () => Promise<unknown>;
}

/** A venue feedback read that failed: said out loud, with a way to try again. */
export function VenueFeedbackLoadError({ testID, onRetry }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <YStack gap={12} testID={testID}>
      <Text role="alert" fontSize={14} color="$danger">
        {t('venueFeedback.errors.boundary')}
      </Text>
      <DuncitButton
        testID={`${testID}-retry`}
        label={t('venueFeedback.errors.retry')}
        onPress={() => fireAndForget(onRetry())}
      />
    </YStack>
  );
}
