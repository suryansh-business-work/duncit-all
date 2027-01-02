import { Box, Divider, Stack, Typography } from '@mui/material';
import CardGiftcardIcon from '@mui/icons-material/CardGiftcard';
import type { LeaderboardCategory } from '@duncit/utils';
import SettingsSheetRow from '../account-page/SettingsSheetRow';
import type { LeaderboardConfigData, LeaderboardReward } from './queries';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  config: LeaderboardConfigData;
  category: LeaderboardCategory;
}

function RewardRow({ reward }: Readonly<{ reward: LeaderboardReward }>) {
  const { t } = useTranslation();
  const rankLabel =
    reward.rank_from === reward.rank_to
      ? t('mweb.leaderboard.rewardRankOne', { vars: { from: reward.rank_from } })
      : t('mweb.leaderboard.rewardRankRange', {
          vars: { from: reward.rank_from, to: reward.rank_to },
        });
  const rowTestId = `leaderboard-reward-${reward.period}-${reward.rank_from}-${reward.rank_to}`;
  return (
    <Box data-testid={rowTestId}>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <Typography variant="body2" sx={{ color: 'text.secondary', flexShrink: 0 }}>
          {rankLabel}
        </Typography>
        <Typography variant="body2" sx={{ fontWeight: 700, textAlign: 'right' }}>
          {reward.title}
        </Typography>
      </Stack>
      {reward.description !== '' && (
        <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
          {reward.description}
        </Typography>
      )}
    </Box>
  );
}

interface RewardGroupProps {
  title: string;
  rewards: LeaderboardReward[];
  testId: string;
}

function RewardGroup({ title, rewards, testId }: Readonly<RewardGroupProps>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1} data-testid={testId}>
      <Typography component="h3" variant="body2" sx={{ fontWeight: 700 }}>
        {title}
      </Typography>
      {rewards.length === 0 ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('mweb.leaderboard.rewardsEmpty')}
        </Typography>
      ) : (
        rewards.map((reward) => (
          <RewardRow key={`${reward.period}-${reward.rank_from}-${reward.rank_to}-${reward.title}`} reward={reward} />
        ))
      )}
    </Stack>
  );
}

/** "Rewards" — a row that opens the prizes promised for this board, month-end
 * and year-end, admin-curated. Native twin: LeaderboardRewards. */
export default function RewardsCard({ config, category }: Readonly<Props>) {
  const { t } = useTranslation();
  const rewards = config.rewards.filter((reward) => reward.category === category);
  const monthly = rewards.filter((reward) => reward.period === 'MONTHLY');
  const yearly = rewards.filter((reward) => reward.period === 'YEARLY');
  const onlyYearly = monthly.length === 0 && yearly.length > 0;

  return (
    <SettingsSheetRow
      testId="leaderboard-rewards"
      icon={<CardGiftcardIcon />}
      title={t('mweb.leaderboard.rewardsTitle')}
      subtitle={t(onlyYearly ? 'mweb.leaderboard.rewardsYearly' : 'mweb.leaderboard.rewardsMonthly')}
    >
      {rewards.length === 0 ? (
        <Typography variant="body2" data-testid="leaderboard-rewards-empty" sx={{ color: 'text.secondary' }}>
          {t('mweb.leaderboard.rewardsEmpty')}
        </Typography>
      ) : (
        <Stack spacing={1.5}>
          <RewardGroup
            title={t('mweb.leaderboard.rewardsMonthly')}
            rewards={monthly}
            testId="leaderboard-rewards-monthly"
          />
          <Divider />
          <RewardGroup
            title={t('mweb.leaderboard.rewardsYearly')}
            rewards={yearly}
            testId="leaderboard-rewards-yearly"
          />
        </Stack>
      )}
    </SettingsSheetRow>
  );
}
