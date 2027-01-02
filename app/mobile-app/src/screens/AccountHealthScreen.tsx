import type { ReactNode } from 'react';
import { Spinner, Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { RiseItem } from '@/animations/RiseItem';
import { HealthBreakdown, HealthMeter } from '@/components/health';
import { StackScreen } from '@/components/StackScreen';
import { PAGE_CONTENT } from '@/components/ui-standard';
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
        contentContainerStyle={{ ...PAGE_CONTENT, gap: spacing.sectionGap }}
      >
        <RiseItem index={0}>
          <YStack alignItems="center">
            <HealthMeter
              score={health.total_score}
              band={health.band}
              label={t('mweb.common.accountHealth')}
            />
          </YStack>
        </RiseItem>
        <RiseItem index={1}>
          <HealthBreakdown score={health} onAppealed={reload} />
        </RiseItem>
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
