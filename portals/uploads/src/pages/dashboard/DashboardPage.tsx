import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Grid, Skeleton, Stack } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { PageHeader } from '@duncit/ui';
import { uploadsLog } from '../../lib/logger';
import { useIsSuperAdmin } from '../../lib/roles';
import ActivityChart from './ActivityChart';
import BackfillButton from './BackfillButton';
import Breakdowns from './Breakdowns';
import BytesChart from './BytesChart';
import KpiTiles from './KpiTiles';
import RangeSelect from './RangeSelect';
import { fillDayPoints } from './dayPoints';
import { UPLOADS_DASHBOARD, type DashboardData, type DashboardVars } from './queries';
import { useDashboardDays } from './useDashboardDays';

/**
 * The console's home: how many files Duncit holds and where, what came in and
 * went out in the window (the last 7, 30 or 90 days, in the URL), who uploaded
 * it, how the AI audit judged it and how much room the VPS disk has left.
 */
export default function DashboardPage() {
  const { t } = useTranslation();
  const { dayKey, now } = useDateFormat();
  const superAdmin = useIsSuperAdmin();
  const { days, setDays } = useDashboardDays();
  const { data, loading, error, refetch } = useQuery<DashboardData, DashboardVars>(UPLOADS_DASHBOARD, {
    variables: { days },
    fetchPolicy: 'cache-and-network',
  });
  const dashboard = data?.uploadsDashboard;
  const points = useMemo(() => fillDayPoints(dashboard?.by_day ?? [], days, now(), dayKey), [dashboard, days, now, dayKey]);
  const waiting = loading && !dashboard;
  const reload = () => fireAndForget(refetch(), uploadsLog, 'UploadsDashboard', 'refetch');

  return (
    <Stack spacing={3}>
      <PageHeader
        title={t('uploads.dashboard.title')}
        subtitle={t('uploads.dashboard.subtitle')}
        actions={superAdmin ? <BackfillButton onDone={reload} /> : null}
      />
      <RangeSelect days={days} onChange={setDays} />
      {error && !dashboard ? (
        <Alert
          severity="error"
          action={
            <DuncitButton color="inherit" size="small" onClick={reload}>
              {t('shell.common.retry')}
            </DuncitButton>
          }
        >
          {t('uploads.common.loadFailed')}
        </Alert>
      ) : null}
      <KpiTiles dashboard={dashboard} loading={waiting} />
      {waiting ? <Skeleton variant="rounded" height={300} /> : null}
      {dashboard && dashboard.total_files === 0 ? (
        <Alert severity="info" data-testid="uploads-dashboard-empty">
          {t('uploads.dashboard.empty')}
        </Alert>
      ) : null}
      {dashboard && dashboard.total_files > 0 ? (
        <>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, lg: 6 }}>
              <ActivityChart days={points} />
            </Grid>
            <Grid size={{ xs: 12, lg: 6 }}>
              <BytesChart days={points} />
            </Grid>
          </Grid>
          <Breakdowns dashboard={dashboard} />
        </>
      ) : null}
    </Stack>
  );
}
