import { useState } from 'react';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { AiUsagePanel, AiUsageRequestDialog } from '@/components/ai-usage';
import { DuncitButton } from '@/components/DuncitButton';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { ListSkeleton } from '@/components/Skeleton';
import { StackScreen } from '@/components/StackScreen';
import { useAiUsage } from '@/hooks/useAiUsage';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';

/**
 * Menu → AI usage: the member's AI limit, what they used and a request for
 * more. RN twin of mWeb's AiUsagePage (rule 27).
 */
export function AiUsageScreen() {
  const { t } = useTranslation();
  const { usage, isLoading, failed, reload } = useAiUsage();
  const [asking, setAsking] = useState(false);
  const refresh = () => fireAndForget(reload());
  return (
    <StackScreen title={t('aiLimits.page.title')} testID="ai-usage-page">
      <RefreshScrollView
        flex={1}
        contentContainerStyle={{
          padding: 16,
          paddingHorizontal: spacing.screen,
          gap: 16,
          paddingBottom: 32,
        }}
      >
        <Text fontSize={14} color="$muted">
          {t('aiLimits.page.subtitle')}
        </Text>
        {usage ? <AiUsagePanel usage={usage} onRequest={() => setAsking(true)} /> : null}
        {!usage && isLoading ? (
          <YStack marginHorizontal={-spacing.screen}>
            <ListSkeleton />
          </YStack>
        ) : null}
        {!usage && failed ? (
          <YStack gap={12} testID="ai-usage-error">
            <Text role="alert" fontSize={14} color="$danger">
              {t('aiLimits.page.loadFailed')}
            </Text>
            <DuncitButton
              testID="ai-usage-retry"
              label={t('aiLimits.page.retry')}
              onPress={refresh}
            />
          </YStack>
        ) : null}
      </RefreshScrollView>
      {asking ? <AiUsageRequestDialog onClose={() => setAsking(false)} onSent={refresh} /> : null}
    </StackScreen>
  );
}
