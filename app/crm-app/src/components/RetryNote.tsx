import { Text, YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  /** What could not be loaded; nothing is drawn without it. */
  error: string | null;
  onRetry: () => Promise<void>;
  testID: string;
}

/** A list inside a form that could not be read: what failed, and Try again under it. */
export function RetryNote({ error, onRetry, testID }: Readonly<Props>) {
  const { t } = useTranslation();
  if (!error) return null;
  return (
    <YStack gap="$1" role="alert" testID={testID}>
      <Text color="$danger" fontSize="$2">
        {error}
      </Text>
      <DuncitButton
        label={t('shell.common.retry')}
        onPress={() => fireAndForget(onRetry(), logs.crmApp, 'crm-app/RetryNote', 'retry')}
        variant="outline"
        size="sm"
        testID={`${testID}-retry`}
      />
    </YStack>
  );
}
