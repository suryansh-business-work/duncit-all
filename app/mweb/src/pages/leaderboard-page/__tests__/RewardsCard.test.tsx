import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import RewardsCard from '../RewardsCard';
import { fallbackT } from '../../../i18n/fallback';
import type { LeaderboardConfigData, LeaderboardReward } from '../queries';

const reward = (over: Partial<LeaderboardReward>): LeaderboardReward => ({
  category: 'POD_HOSTING',
  period: 'MONTHLY',
  rank_from: 1,
  rank_to: 1,
  title: 'Gold hamper',
  description: '',
  ...over,
});

const card = (rewards: LeaderboardReward[], category = 'POD_HOSTING') => {
  render(<RewardsCard config={{ rewards } as unknown as LeaderboardConfigData} category={category as never} />);
  fireEvent.click(screen.getByTestId('leaderboard-rewards'));
};

describe('RewardsCard', () => {
  it('says there are no prizes when none match the category', () => {
    card([reward({ category: 'OTHER' })]);
    expect(screen.getByTestId('leaderboard-rewards-empty')).toHaveTextContent(fallbackT('mweb.leaderboard.rewardsEmpty'));
    expect(screen.queryByTestId('leaderboard-rewards-monthly')).not.toBeInTheDocument();
  });

  it('lists monthly and yearly groups with a single-rank and a range label', () => {
    card([
      reward({ description: 'Top host' }),
      reward({ rank_from: 2, rank_to: 5, title: 'Voucher' }),
      reward({ period: 'YEARLY', title: 'Trip' }),
    ]);
    expect(screen.getByTestId('leaderboard-rewards-monthly')).toHaveTextContent('Gold hamper');
    expect(screen.getByTestId('leaderboard-rewards-monthly')).toHaveTextContent('Top host');
    expect(screen.getByTestId('leaderboard-reward-MONTHLY-1-1')).toHaveTextContent(
      fallbackT('mweb.leaderboard.rewardRankOne', { vars: { from: 1 } })
    );
    expect(screen.getByTestId('leaderboard-reward-MONTHLY-2-5')).toHaveTextContent(
      fallbackT('mweb.leaderboard.rewardRankRange', { vars: { from: 2, to: 5 } })
    );
    expect(screen.getByTestId('leaderboard-rewards-yearly')).toHaveTextContent('Trip');
    expect(screen.getByRole('separator')).toBeInTheDocument();
  });

  it('says so under the month heading when only yearly prizes exist, and names the year on the row', () => {
    card([reward({ period: 'YEARLY', title: 'Trip' })]);
    expect(screen.getByTestId('leaderboard-rewards-monthly')).toHaveTextContent(fallbackT('mweb.leaderboard.rewardsEmpty'));
    expect(screen.getByTestId('leaderboard-rewards-yearly')).toHaveTextContent('Trip');
    expect(screen.getByTestId('leaderboard-rewards')).toHaveTextContent(fallbackT('mweb.leaderboard.rewardsYearly'));
  });

  it('keeps the prizes in the sheet until the row is tapped', () => {
    render(<RewardsCard config={{ rewards: [reward({})] } as unknown as LeaderboardConfigData} category={'POD_HOSTING' as never} />);
    expect(screen.getByTestId('leaderboard-rewards')).toHaveTextContent(fallbackT('mweb.leaderboard.rewardsMonthly'));
    expect(screen.queryByText('Gold hamper')).not.toBeInTheDocument();
  });
});
