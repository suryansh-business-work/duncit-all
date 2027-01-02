import { useState, type ReactNode } from 'react';
import { useQuery } from '@apollo/client/react';
import {
  Alert,
  Box,
  CircularProgress,
  Stack,
  Typography,
} from '@mui/material';
import {
  LEADERBOARD_CATEGORIES,
  LEADERBOARD_PERIODS,
  LEADERBOARD_PERIOD_KEY,
  LEADERBOARD_TAB_KEY,
  type LeaderboardCategory,
  type LeaderboardPeriodKey,
} from '@duncit/utils';
import { DuncitTabs, useTabParam } from '@duncit/tabs';
import YourPointsCard from './YourPointsCard';
import LeaderboardList from './LeaderboardList';
import HowToEarnCard from './HowToEarnCard';
import RewardsCard from './RewardsCard';
import SettingsGroup from '../account-page/SettingsGroup';
import {
  LEADERBOARD_BOARD,
  LEADERBOARD_CONFIG,
  type LeaderboardBoardData,
  type LeaderboardConfigData,
} from './queries';
import { useTranslation } from '../../i18n/useTranslation';

/** The five boards as soft pills that wrap, the picked one filled. Native twin:
 * LeaderboardCategoryTabs. */
const CHIPS_SX = {
  minHeight: 0,
  '& .MuiTabs-indicator': { display: 'none' },
  '& .MuiTabs-list, & .MuiTabs-flexContainer': { flexWrap: 'wrap', gap: 1 },
  '& .MuiTab-root': {
    minHeight: 36,
    minWidth: 0,
    px: 2,
    borderRadius: 999,
    bgcolor: 'var(--duncit-soft)',
    color: 'text.primary',
  },
  '& .MuiTab-root.Mui-selected': { bgcolor: 'primary.main', color: 'primary.contrastText' },
} as const;

/**
 * The Leaderboard — five boards (Users, Hosts, Club Admins, Venues, Brands),
 * a period toggle, the caller's own standing up top, then how points are
 * earned and what finishing well pays. Twin of the native LeaderboardScreen
 * (rule 27); the section is reached only through the flag-gated sidebar row.
 */
export default function LeaderboardPage() {
  const { t } = useTranslation();
  const tabs = useTabParam<LeaderboardCategory>({
    items: LEADERBOARD_CATEGORIES.map((cat) => ({
      value: cat,
      label: t(LEADERBOARD_TAB_KEY[cat]),
      testId: `leaderboard-tab-${cat}`,
    })),
    fallback: 'USER',
  });
  const category = tabs.value;
  const [period, setPeriod] = useState<LeaderboardPeriodKey>('MONTH');

  const { data, loading, error } = useQuery<{ leaderboard: LeaderboardBoardData }>(
    LEADERBOARD_BOARD,
    { variables: { category, period }, fetchPolicy: 'cache-and-network' }
  );
  const { data: configData, loading: configLoading } = useQuery<{
    leaderboardConfig: LeaderboardConfigData;
  }>(LEADERBOARD_CONFIG, { fetchPolicy: 'cache-first' });

  const board = data?.leaderboard ?? null;
  const config = configData?.leaderboardConfig ?? null;

  const spinner = (testId: string) => (
    <Stack
      data-testid={testId}
      sx={{
        alignItems: "center",
        py: 4
      }}>
      <CircularProgress size={24} aria-label={t('mweb.a11y.loading')} />
    </Stack>
  );

  let configSection: ReactNode = null;
  if (configLoading && !config) {
    configSection = spinner('leaderboard-config-loading');
  } else if (config) {
    configSection = (
      <SettingsGroup testId="leaderboard-info">
        <HowToEarnCard config={config} />
        <RewardsCard config={config} category={category} />
      </SettingsGroup>
    );
  }

  return (
    <Box data-testid="leaderboard-page">
      <Stack spacing={2} sx={{ maxWidth: 760, mx: 'auto', width: '100%' }}>
        <Typography component="h1" data-testid="leaderboard-page-title" sx={{ fontSize: 20, fontWeight: 600 }}>
          {t('mweb.leaderboard.title')}
        </Typography>

        <DuncitTabs {...tabs} data-testid="leaderboard-category-tabs" sx={CHIPS_SX} />

        <DuncitTabs<LeaderboardPeriodKey>
          items={LEADERBOARD_PERIODS.map((p) => ({
            value: p,
            label: t(LEADERBOARD_PERIOD_KEY[p]),
            testId: `leaderboard-period-${p}`,
          }))}
          value={period}
          onChange={setPeriod}
          data-testid="leaderboard-period-toggle"
          aria-label={t('mweb.a11y.leaderboardPeriod')}
          sx={{ borderBottom: 1, borderColor: 'divider' }}
        />

        <YourPointsCard board={board} loading={loading} />

        {error && (
          <Alert severity="error" data-testid="leaderboard-error">
            {t('mweb.leaderboard.loadError')}
          </Alert>
        )}

        {loading && !data
          ? spinner('leaderboard-loading')
          : <LeaderboardList rows={board?.rows ?? []} />}

        {configSection}
      </Stack>
    </Box>
  );
}
