import { useSearchParams } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, Button, Skeleton, Stack } from '@mui/material';
import { fireAndForget } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { PageHeader, SectionCard } from '@duncit/ui';
import LanguageToggle from '../../components/LanguageToggle';
import { LEARNING_PORTAL_LOGGER } from '../../lib/learning';
import { MY_LEARNING_DASHBOARD } from '../../lib/queries';
import type { LearningDashboardData } from '../../lib/types';
import { useLearningLanguage } from '../../lib/useLearningLanguage';
import ColleaguesPanel from '../compare/ColleaguesPanel';
import ContinueWatching from './ContinueWatching';
import DailyMinutesCard, { DASHBOARD_RANGES, DEFAULT_RANGE, type DashboardRange } from './DailyMinutesCard';
import HeroStats from './HeroStats';
import PlaylistProgressList from './PlaylistProgressList';
import PortalProgressList from './PortalProgressList';
import RecentlyCompleted from './RecentlyCompleted';

const RANGE_PARAM = 'days';
const TWO_UP_SX = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: 'repeat(2, 1fr)' } } as const;

function rangeOf(raw: string | null): DashboardRange {
  const value = Number(raw);
  return DASHBOARD_RANGES.find((range) => range === value) ?? DEFAULT_RANGE;
}

/** The person's own learning: how far along they are, how long they have studied, and what to watch next. */
export default function LearningDashboardPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const range = rangeOf(params.get(RANGE_PARAM));
  const [language, setLanguage] = useLearningLanguage();
  const { data, previousData, error, refetch } = useQuery<LearningDashboardData>(MY_LEARNING_DASHBOARD, { variables: { days: range, language } });
  const dashboard = (data ?? previousData)?.myLearningDashboard;

  const pickRange = (next: DashboardRange) =>
    setParams(
      (current) => {
        const copy = new URLSearchParams(current);
        if (next === DEFAULT_RANGE) copy.delete(RANGE_PARAM);
        else copy.set(RANGE_PARAM, String(next));
        return copy;
      },
      { replace: true },
    );

  const body = () => {
    if (!dashboard && !error) {
      return (
        <Stack spacing={2} role="status" aria-label={t('learning.dashboard.loading')}>
          <Skeleton variant="rounded" sx={{ height: (theme) => theme.spacing(22) }} />
          <Skeleton variant="rounded" sx={{ height: (theme) => theme.spacing(34) }} />
        </Stack>
      );
    }
    if (!dashboard) {
      return (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={() => fireAndForget(refetch(), LEARNING_PORTAL_LOGGER, 'LearningDashboard', 'retry')}>
              {t('mweb.tutorials.retry')}
            </Button>
          }
        >
          {t('learning.dashboard.loadFailed')}
        </Alert>
      );
    }
    if (dashboard.videos_total === 0) return <Alert severity="info">{t('learning.dashboard.empty')}</Alert>;
    return (
      <Stack spacing={2}>
        {error && <Alert severity="warning">{t('learning.dashboard.staleData')}</Alert>}
        <HeroStats dashboard={dashboard} />
        <ContinueWatching items={dashboard.continue_watching} />
        <DailyMinutesCard days={dashboard.daily} range={range} onRange={pickRange} />
        <Box sx={TWO_UP_SX}>
          <PortalProgressList portals={dashboard.portals} />
          <PlaylistProgressList playlists={dashboard.playlists} language={language} />
        </Box>
        <RecentlyCompleted items={dashboard.recently_completed} />
        <SectionCard title={t('learning.compare.title')} subtitle={t('learning.compare.subtitle')}>
          <ColleaguesPanel portal={null} />
        </SectionCard>
      </Stack>
    );
  };

  return (
    <Stack spacing={2}>
      <PageHeader
        title={t('learning.dashboard.title')}
        subtitle={t('learning.dashboard.subtitle')}
        actions={<LanguageToggle value={language} onChange={setLanguage} />}
      />
      {body()}
    </Stack>
  );
}
