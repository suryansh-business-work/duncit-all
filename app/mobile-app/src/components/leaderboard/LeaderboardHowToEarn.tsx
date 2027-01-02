import { Text, XStack, YStack } from 'tamagui';

import {
  LEADERBOARD_CATEGORIES,
  LEADERBOARD_EARN_KEY,
  LEADERBOARD_POINTS_FIELD,
} from '@duncit/utils';
import { SettingsSheetRow } from '@/components/account/SettingsSheetRow';
import { useTranslation } from '@/hooks/useTranslation';
import type { LeaderboardConfigShape } from './types';

/** "How to increase your points" — a row that opens one line per board, priced
 * live from `leaderboardConfig`; RN twin of mWeb's <HowToEarnCard/>. */
export function LeaderboardHowToEarn({ config }: Readonly<{ config: LeaderboardConfigShape }>) {
  const { t } = useTranslation();
  // A 0-point action is switched off — promising it would be a lie.
  const active = LEADERBOARD_CATEGORIES.filter(
    (category) => (config[LEADERBOARD_POINTS_FIELD[category]] ?? 0) > 0,
  );
  const first = active[0];
  if (!first) return null;
  const points = (category: (typeof active)[number]) =>
    t('mweb.leaderboard.earnPoints', {
      vars: { points: config[LEADERBOARD_POINTS_FIELD[category]] },
    });

  return (
    <SettingsSheetRow
      testID="leaderboard-how-to-earn"
      icon="trending-up"
      title={t('mweb.leaderboard.howToTitle')}
      subtitle={points(first)}
    >
      <YStack gap={16}>
        {active.map((category) => (
          <XStack
            key={category}
            testID={`leaderboard-how-to-earn-row-${category}`}
            alignItems="center"
            gap={16}
          >
            <Text flex={1} fontSize={14} color="$muted">
              {t(LEADERBOARD_EARN_KEY[category])}
            </Text>
            <Text fontSize={14} fontWeight="700" color="$color">
              {points(category)}
            </Text>
          </XStack>
        ))}
      </YStack>
    </SettingsSheetRow>
  );
}
