import type { ReactNode } from 'react';
import { Spinner, Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { HealthBreakdown, HealthMeter } from '@/components/health';
import { StackScreen } from '@/components/StackScreen';
import { useLoadingRegion } from '@/components/Skeleton';
import { useAccountHealth } from '@/hooks/useHealth';
import { toErrorMessage } from '@/utils/errors';
import { useTranslation } from '@/hooks/useTranslation';
import { RefreshScrollView } from '@/components/PullToRefresh';

/** Account Health detail — meter + score breakdown + admin remarks.
 * RN twin of mWeb's AccountHealthPage. */
export function AccountHealthScreen() {
  const { t } = useTranslation();
  const { health, isLoading, error, reload } = useAccountHealth();
  const loadingRegion = useLoadingRegion();

  let body: ReactNode;
  if (isLoading && !health) {
    body = (
      <YStack flex={1} alignItems="center" justifyContent="center">
        <Spinner testID="account-health-loading" color="$primary" {...loadingRegion} />
      </YStack>
    );
  } else if (error) {
    body = (
      <Text
        testID="account-health-error"
        role="alert"
        padding={24}
        paddingHorizontal={spacing.screen}
        color="$danger"
      >
        {toErrorMessage(error)}
      </Text>
    );
  } else if (health) {
    body = (
      <RefreshScrollView
        flex={1}
        contentContainerStyle={{ padding: 16, paddingHorizontal: spacing.screen, gap: 20 }}
      >
        <YStack alignItems="center">
          <HealthMeter
            score={health.total_score}
            band={health.band}
            label={t('mweb.common.accountHealth')}
          />
        </YStack>
        <HealthBreakdown score={health} onAppealed={reload} />
      </RefreshScrollView>
    );
  } else {
    body = (
      <Text
        testID="account-health-missing"
        padding={24}
        paddingHorizontal={spacing.screen}
        color="$muted"
      >
        Account health is not available yet.
      </Text>
    );
  }

  return (
    <StackScreen title={t('mweb.common.accountHealth')} testID="account-health-screen">
      {body}
    </StackScreen>
  );
}
