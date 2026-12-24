import { Link as RouterLink } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Alert, Button, Skeleton, Stack } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { fireAndForget } from '@duncit/logs';
import { useSetBreadcrumbs, useTranslation } from '@duncit/shell';
import { PageHeader, SectionCard } from '@duncit/ui';
import DailyChart from '../../components/DailyChart';
import ManagerOnly from '../../components/ManagerOnly';
import { errorCodeOf, LEARNING_PORTAL_LOGGER, TEAM_PATH } from '../../lib/learning';
import { LEARNING_USER_REPORT } from '../../lib/queries';
import type { LearningUserReportData } from '../../lib/types';
import PortalProgressList from '../dashboard/PortalProgressList';
import TeamFilters from './TeamFilters';
import UserReportSummary from './UserReportSummary';
import UserVideosTable from './UserVideosTable';
import { useTeamFilters } from './useTeamFilters';

/**
 * One person's report (managers): the verdict in a sentence, then the facts —
 * days studied, minutes per day, progress per console and how each video was
 * watched — for the date range chosen.
 */
export default function UserReportPage({ userId }: Readonly<{ userId: string }>) {
  const { t } = useTranslation();
  const filters = useTeamFilters();
  const { portal, from, to, problem } = filters;
  const { data, loading, error, refetch } = useQuery<LearningUserReportData>(LEARNING_USER_REPORT, {
    variables: { user_id: userId, from, to, portal },
    skip: problem !== null,
  });
  const report = data?.learningUserReport;
  useSetBreadcrumbs(report ? [{ label: t('learning.team.title'), to: `${TEAM_PATH}?${filters.query}` }, { label: report.name }] : null);

  const body = () => {
    if (problem) return <Alert severity="warning">{t('learning.team.rangeFix')}</Alert>;
    if (loading && !report) {
      return (
        <Stack spacing={2} role="status" aria-label={t('learning.report.loading')}>
          <Skeleton variant="rounded" sx={{ height: (theme) => theme.spacing(16) }} />
          <Skeleton variant="rounded" sx={{ height: (theme) => theme.spacing(32) }} />
        </Stack>
      );
    }
    if (!report) {
      const code = errorCodeOf(error);
      if (code === 'FORBIDDEN') return <Alert severity="info">{t('learning.team.managersOnly')}</Alert>;
      if (code === 'NOT_FOUND') return <Alert severity="info">{t('learning.report.notFound')}</Alert>;
      return (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={() => fireAndForget(refetch(), LEARNING_PORTAL_LOGGER, 'LearningReport', 'retry')}>
              {t('mweb.tutorials.retry')}
            </Button>
          }
        >
          {t('learning.report.loadFailed')}
        </Alert>
      );
    }
    return (
      <Stack spacing={2}>
        <UserReportSummary report={report} />
        <SectionCard title={t('learning.chart.title')} subtitle={t('learning.report.chartSubtitle')}>
          <DailyChart days={report.daily} title={t('learning.chart.title')} showFast />
        </SectionCard>
        <PortalProgressList portals={report.portals} />
        <SectionCard title={t('learning.report.videosTitle')}>
          <UserVideosTable videos={report.videos} />
        </SectionCard>
      </Stack>
    );
  };

  return (
    <ManagerOnly message={t('learning.team.managersOnly')}>
      <Stack spacing={2}>
        <Button component={RouterLink} to={`${TEAM_PATH}?${filters.query}`} startIcon={<ArrowBackIcon />} sx={{ alignSelf: 'flex-start' }}>
          {t('learning.report.back')}
        </Button>
        <PageHeader title={report?.name ?? t('learning.report.title')} subtitle={report?.email ?? t('learning.report.subtitle')} />
        <TeamFilters filters={filters} />
        {body()}
      </Stack>
    </ManagerOnly>
  );
}
