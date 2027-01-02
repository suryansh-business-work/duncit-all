import { SafeAreaView } from 'react-native-safe-area-context';
import { Spinner, Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { DuncitButton } from '@/components/DuncitButton';
import { useGoBack } from '@/hooks/useGoBack';
import { useTranslation } from '@/hooks/useTranslation';
import { AskBackButton } from './AskBackButton';

/** Before Ask Duncit knows who it is for: waiting, or a retry. Both keep a way back. */
export function AskUnready({
  failed,
  onRetry,
}: Readonly<{ failed: boolean; onRetry: () => void }>) {
  const { t } = useTranslation();
  const goBack = useGoBack();
  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1 }}>
      <YStack alignItems="flex-start" paddingHorizontal={spacing.screen} paddingVertical={8}>
        <AskBackButton onPress={goBack} />
      </YStack>
      <YStack
        flex={1}
        alignItems="center"
        justifyContent="center"
        gap={12}
        padding={24}
        paddingHorizontal={spacing.screen}
      >
        {failed ? (
          <>
            <Text color="$danger" role="alert">
              {t('askDuncit.errors.INTERNAL')}
            </Text>
            <DuncitButton label={t('askDuncit.retry')} onPress={onRetry} />
          </>
        ) : (
          <Spinner size="large" aria-label={t('askDuncit.loading')} />
        )}
      </YStack>
    </SafeAreaView>
  );
}
