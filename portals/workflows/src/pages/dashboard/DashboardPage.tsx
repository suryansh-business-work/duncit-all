import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { useSearchParams } from 'react-router';
import { Alert, Stack, ToggleButton, ToggleButtonGroup } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { DuncitDashboard } from '@duncit/dashboard';
import { useTranslation } from '@duncit/shell';
import { PageHeader, QueryGuard } from '@duncit/ui';
import { DASHBOARD } from '../../graphql/operations';
import type { Dashboard } from '../../lib/types';
import { fillDays } from './days';
import { buildWidgets } from './widgets';

const RANGES = [7, 30, 90] as const;
type Range = (typeof RANGES)[number];
/** Kept fresh while it is open: runs come and go by themselves. */
const REFRESH_MS = 15_000;

/** The window, in the URL so a link keeps it. */
function useRange(): [Range, (range: Range) => void] {
  const [params, setParams] = useSearchParams();
  const range = RANGES.find((days) => String(days) === params.get('days')) ?? 30;
  return [range, (next) => setParams({ days: String(next) }, { replace: true })];
}

/** The console's home: what ran, how well, what is going and what waits. Every panel can be moved. */
export default function DashboardPage() {
  const { t } = useTranslation();
  const { dayKey, now } = useDateFormat();
  const [range, setRange] = useRange();
  const { data, loading, error } = useQuery<{ workflowDashboard: Dashboard }>(DASHBOARD, { variables: { days: range }, fetchPolicy: 'cache-and-network', pollInterval: REFRESH_MS });
  const dashboard = data?.workflowDashboard;
  const days = useMemo(() => fillDays(dashboard?.by_day ?? [], range, now(), dayKey), [dashboard, range, now, dayKey]);
  const header = (
    <Stack spacing={2}>
      <PageHeader
        title={t('workflows.dashboard.title')}
        subtitle={t('workflows.dashboard.range', { vars: { days: range } })}
        actions={
          <ToggleButtonGroup exclusive size="small" value={range} aria-label={t('workflows.dashboard.rangeLabel')} onChange={(_event, next: Range | null) => next && setRange(next)}>
            {RANGES.map((option) => (
              <ToggleButton key={option} value={option}>
                {t('workflows.dashboard.range', { vars: { days: option } })}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        }
      />
      {dashboard?.paused ? <Alert severity="warning">{t('workflows.dashboard.pausedTitle')}</Alert> : null}
    </Stack>
  );
  return (
    <QueryGuard loading={loading && !dashboard} error={dashboard ? undefined : error}>
      {dashboard ? <DuncitDashboard dashboardId="workflows.overview" header={header} widgets={buildWidgets({ dashboard, days, t })} /> : null}
    </QueryGuard>
  );
}
