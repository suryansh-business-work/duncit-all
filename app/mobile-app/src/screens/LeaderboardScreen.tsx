import { useEffect, useState } from 'react';
import { Spinner, Text, YStack } from 'tamagui';
import type { ResultOf } from '@graphql-typed-document-node/core';

import { spacing } from '@duncit/auth-tokens';
import type { LeaderboardCategory, LeaderboardPeriodKey } from '@duncit/utils';
import type {
  LeaderboardCategory as GqlLeaderboardCategory,
  LeaderboardPeriod as GqlLeaderboardPeriod,
} from '@/generated/graphql/graphql';
import { SettingsGroup } from '@/components/account/SettingsGroup';
import { StackScreen } from '@/components/StackScreen';
import { useLoadingRegion } from '@/components/Skeleton';
import {
  LeaderboardBoardList,
  LeaderboardCategoryTabs,
  LeaderboardHowToEarn,
  LeaderboardPeriodToggle,
  LeaderboardRewards,
  LeaderboardYourPoints,
} from '@/components/leaderboard';
import {
  MobileLeaderboardBoardDocument,
  MobileLeaderboardConfigDocument,
} from '@/graphql/leaderboard';
import { graphqlRequest } from '@/services/graphql.client';
import { useTranslation } from '@/hooks/useTranslation';
import { RefreshScrollView } from '@/components/PullToRefresh';

type BoardData = ResultOf<typeof MobileLeaderboardBoardDocument>['leaderboard'];
type ConfigData = ResultOf<typeof MobileLeaderboardConfigDocument>['leaderboardConfig'];

/**
 * The Leaderboard — five boards (Users, Hosts, Club Admins, Venues, Brands),
 * a period toggle, the caller's own standing up top, then how points are
 * earned and what finishing well pays. RN twin of mWeb's LeaderboardPage
 * (rule 27); reached only through the flag-gated sidebar section.
 */
export function LeaderboardScreen() {
  const { t } = useTranslation();
  const [category, setCategory] = useState<LeaderboardCategory>('USER');
  const [period, setPeriod] = useState<LeaderboardPeriodKey>('MONTH');
  const [board, setBoard] = useState<BoardData | null>(null);
  const [config, setConfig] = useState<ConfigData | null>(null);
  const [isConfigLoading, setIsConfigLoading] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const loadingRegion = useLoadingRegion();

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setHasError(false);
    graphqlRequest(
      MobileLeaderboardBoardDocument,
      {
        // The generated enums share these exact string values (AdSlot precedent).
        category: category as GqlLeaderboardCategory,
        period: period as GqlLeaderboardPeriod,
      },
      { auth: true },
    )
      .then((data) => active && setBoard(data.leaderboard))
      .catch(() => active && setHasError(true))
      .finally(() => active && setIsLoading(false));
    return () => {
      active = false;
    };
  }, [category, period]);

  useEffect(() => {
    let active = true;
    graphqlRequest(MobileLeaderboardConfigDocument)
      .then((data) => active && setConfig(data.leaderboardConfig))
      .catch(() => {
        // Reference data — without it the earn/reward cards simply stay off.
      })
      .finally(() => active && setIsConfigLoading(false));
    return () => {
      active = false;
    };
  }, []);

  let configBody = null;
  if (isConfigLoading && !config) {
    configBody = (
      <YStack
        alignItems="center"
        paddingVertical={32}
        testID="leaderboard-config-loading"
        {...loadingRegion}
      >
        <Spinner size="large" />
      </YStack>
    );
  } else if (config) {
    configBody = (
      <YStack marginHorizontal={16}>
        <SettingsGroup>
          <LeaderboardHowToEarn config={config} />
          <LeaderboardRewards config={config} category={category} />
        </SettingsGroup>
      </YStack>
    );
  }

  let boardBody;
  if (hasError) {
    boardBody = (
      <Text
        testID="leaderboard-error"
        role="alert"
        paddingHorizontal={spacing.screen}
        fontSize={13}
        color="$danger"
      >
        {t('mweb.leaderboard.loadError')}
      </Text>
    );
  } else if (isLoading && !board) {
    boardBody = (
      <YStack
        alignItems="center"
        paddingVertical={32}
        testID="leaderboard-loading"
        {...loadingRegion}
      >
        <Spinner size="large" />
      </YStack>
    );
  } else {
    boardBody = <LeaderboardBoardList rows={board?.rows ?? []} />;
  }

  return (
    <StackScreen title={t('mweb.leaderboard.title')} testID="leaderboard-screen">
      <RefreshScrollView flex={1} showsVerticalScrollIndicator={false}>
        <YStack gap={16} paddingVertical={12} paddingBottom={24}>
          <LeaderboardCategoryTabs value={category} onChange={setCategory} />
          <LeaderboardPeriodToggle value={period} onChange={setPeriod} />
          <LeaderboardYourPoints board={board} isLoading={isLoading} />
          {boardBody}
          {configBody}
        </YStack>
      </RefreshScrollView>
    </StackScreen>
  );
}
