import { Separator, Text, XStack, YStack } from 'tamagui';

import type { LeaderboardCategory } from '@duncit/utils';
import { SettingsSheetRow } from '@/components/account/SettingsSheetRow';
import { useTranslation } from '@/hooks/useTranslation';
import type { LeaderboardConfigShape, LeaderboardRewardShape } from './types';

function RewardRow({ reward }: Readonly<{ reward: LeaderboardRewardShape }>) {
  const { t } = useTranslation();
  const rankLabel =
    reward.rank_from === reward.rank_to
      ? t('mweb.leaderboard.rewardRankOne', { vars: { from: reward.rank_from } })
      : t('mweb.leaderboard.rewardRankRange', {
          vars: { from: reward.rank_from, to: reward.rank_to },
        });
  return (
    <YStack gap={2}>
      <XStack gap={16} alignItems="flex-start" justifyContent="space-between">
        <Text fontSize={14} color="$muted">
          {rankLabel}
        </Text>
        <Text flex={1} textAlign="right" fontSize={14} fontWeight="700" color="$color">
          {reward.title}
        </Text>
      </XStack>
      {reward.description !== '' && (
        <Text fontSize={12} color="$muted">
          {reward.description}
        </Text>
      )}
    </YStack>
  );
}

function RewardGroup({
  title,
  rewards,
}: Readonly<{ title: string; rewards: LeaderboardRewardShape[] }>) {
  const { t } = useTranslation();
  return (
    <YStack gap={8}>
      <Text role="heading" fontSize={14} fontWeight="700" color="$color">
        {title}
      </Text>
      {rewards.length === 0 ? (
        <Text fontSize={14} color="$muted">
          {t('mweb.leaderboard.rewardsEmpty')}
        </Text>
      ) : (
        rewards.map((reward) => (
          <RewardRow
            key={`${reward.period}-${reward.rank_from}-${reward.rank_to}-${reward.title}`}
            reward={reward}
          />
        ))
      )}
    </YStack>
  );
}

/** "Rewards" — a row that opens the prizes promised for this board, month-end
 * and year-end, admin-curated; RN twin of mWeb's <RewardsCard/>. */
export function LeaderboardRewards({
  config,
  category,
}: Readonly<{ config: LeaderboardConfigShape; category: LeaderboardCategory }>) {
  const { t } = useTranslation();
  const rewards = config.rewards.filter((reward) => reward.category === category);
  const monthly = rewards.filter((reward) => reward.period === 'MONTHLY');
  const yearly = rewards.filter((reward) => reward.period === 'YEARLY');
  const onlyYearly = monthly.length === 0 && yearly.length > 0;

  return (
    <SettingsSheetRow
      testID="leaderboard-rewards"
      icon="card-giftcard"
      title={t('mweb.leaderboard.rewardsTitle')}
      subtitle={t(
        onlyYearly ? 'mweb.leaderboard.rewardsYearly' : 'mweb.leaderboard.rewardsMonthly',
      )}
    >
      {rewards.length === 0 ? (
        <Text fontSize={14} color="$muted">
          {t('mweb.leaderboard.rewardsEmpty')}
        </Text>
      ) : (
        <YStack gap={12}>
          <RewardGroup title={t('mweb.leaderboard.rewardsMonthly')} rewards={monthly} />
          <Separator borderColor="$borderColor" />
          <RewardGroup title={t('mweb.leaderboard.rewardsYearly')} rewards={yearly} />
        </YStack>
      )}
    </SettingsSheetRow>
  );
}
