import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, CircularProgress, Paper, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { PageHeader } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { createLogger, fireAndForget } from '@duncit/logs';
import DailyLineChart from '../charts/DailyLineChart';
import DaysPicker, { type Days } from '../charts/DaysPicker';
import { SURVEY_DASHBOARD } from '../queries';
import DashboardBreakdowns from './DashboardBreakdowns';
import DashboardTiles from './DashboardTiles';
import TopSurveysTable from './TopSurveysTable';

const logger = createLogger('portal');
const K = 'externalSurveys.dashboard';

/** Onboarding › Surveys › Survey Dashboard: external and internal survey activity over the last 7, 30 or 90 days. */
export default function SurveyDashboardPage() {
  const { t } = useTranslation();
  const [days, setDays] = useState<Days>(30);
  const { data, loading, error, refetch } = useQuery(SURVEY_DASHBOARD, { variables: { days }, fetchPolicy: 'cache-and-network' });
  const dashboard = data?.surveyDashboard;

  return (
    <Stack spacing={2}>
      <PageHeader title={t(`${K}.title`)} subtitle={t(`${K}.subtitle`)} actions={<DaysPicker value={days} onChange={setDays} />} />
      {loading && !dashboard && (
        <Stack sx={{ alignItems: 'center', py: 6 }}>
          <CircularProgress aria-label={t(`${K}.loading`)} />
        </Stack>
      )}
      {error && (
        <Alert
          severity="error"
          action={
            <DuncitButton color="inherit" size="small" onClick={() => fireAndForget(refetch(), logger, 'survey-dashboard', 'retry')}>
              {t('shell.common.retry')}
            </DuncitButton>
          }
        >
          {t(`${K}.loadFailed`)}
        </Alert>
      )}
      {dashboard && (
        <>
          <DashboardTiles data={dashboard} />
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700, mb: 1 }}>
              {t(`${K}.dailyTitle`)}
            </Typography>
            <DailyLineChart
              dates={dashboard.daily.map((d) => d.date)}
              series={[
                { label: t(`${K}.externalSeries`), data: dashboard.daily.map((d) => d.external), tone: 'primary' },
                { label: t(`${K}.internalSeries`), data: dashboard.daily.map((d) => d.internal), tone: 'secondary' },
              ]}
              title={t(`${K}.dailyTitle`)}
              emptyText={t(`${K}.noDaily`)}
              testId="dashboard-daily"
            />
          </Paper>
          <DashboardBreakdowns data={dashboard} />
          <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
            {t(`${K}.topTitle`)}
          </Typography>
          <TopSurveysTable rows={dashboard.top_surveys} />
        </>
      )}
    </Stack>
  );
}
