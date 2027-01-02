import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import { Stack, Typography } from '@mui/material';
import { LEADERBOARD_CATEGORIES, LEADERBOARD_EARN_KEY, LEADERBOARD_POINTS_FIELD } from '@duncit/utils';
import SettingsSheetRow from '../account-page/SettingsSheetRow';
import type { LeaderboardConfigData } from './queries';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  config: LeaderboardConfigData;
}

/** "How to increase your points" — a row that opens one line per board, priced
 * live from `leaderboardConfig` so an admin edit changes the promise, not a
 * release. Native twin: LeaderboardHowToEarn. */
export default function HowToEarnCard({ config }: Readonly<Props>) {
  const { t } = useTranslation();
  // A 0-point action is switched off — promising it would be a lie.
  const active = LEADERBOARD_CATEGORIES.filter(
    (category) => (config[LEADERBOARD_POINTS_FIELD[category]] ?? 0) > 0
  );
  if (active.length === 0) return null;
  const points = (category: (typeof active)[number]) =>
    t('mweb.leaderboard.earnPoints', { vars: { points: config[LEADERBOARD_POINTS_FIELD[category]] } });

  return (
    <SettingsSheetRow
      testId="leaderboard-how-to-earn"
      icon={<TrendingUpIcon />}
      title={t('mweb.leaderboard.howToTitle')}
      subtitle={points(active[0])}
    >
      <Stack spacing={2}>
        {active.map((category) => (
          <Stack
            key={category}
            direction="row"
            spacing={2}
            data-testid={`leaderboard-how-to-earn-row-${category}`}
            sx={{ alignItems: 'center' }}
          >
            <Typography variant="body2" sx={{ flex: 1, color: 'text.secondary' }}>
              {t(LEADERBOARD_EARN_KEY[category])}
            </Typography>
            <Typography
              variant="body2"
              data-testid={`leaderboard-how-to-earn-points-${category}`}
              sx={{ fontWeight: 700 }}
            >
              {points(category)}
            </Typography>
          </Stack>
        ))}
      </Stack>
    </SettingsSheetRow>
  );
}
