import { useMemo } from 'react';
import { Link as RouterLink } from 'react-router';
import { Card, CardContent, Link, Stack, Typography } from '@mui/material';
import { HelpTip } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import LineTrendChart, { type TrendSeries } from '../social-accounts-page/analytics/LineTrendChart';
import { dayLabels, useFigures } from '../analytics-shared/format';
import { kpiLabel } from '../analytics-shared/copy';
import { DASHBOARD_LINKS } from './links';
import type { DashboardTrend } from './queries';

const total = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0);

/**
 * Engagement, new leads and clicks per day — the Analytics › Overview trend,
 * on the dashboard's window. The totals line under the chart is its text
 * alternative: the same three figures, readable without the canvas.
 */
export default function TrendCard({ trend }: Readonly<{ trend: DashboardTrend }>) {
  const { t } = useTranslation();
  const figures = useFigures();
  const { daily } = trend;
  const { days } = trend.window;
  const title = t('marketing.analytics.trendTitle');
  const labels = useMemo(() => dayLabels(days), [days]);
  const series = useMemo<TrendSeries[]>(
    () => [
      { label: kpiLabel(t, 'engagement'), values: daily.engagement },
      { label: kpiLabel(t, 'newLeads'), values: daily.new_leads },
      { label: kpiLabel(t, 'clicks'), values: daily.clicks },
    ],
    [t, daily],
  );
  const totals = { engagement: total(daily.engagement), leads: total(daily.new_leads), clicks: total(daily.clicks) };
  const empty = totals.engagement + totals.leads + totals.clicks === 0;

  return (
    <Card variant="outlined" data-testid="dashboard-trend">
      <CardContent>
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', minWidth: 0 }}>
            <Typography component="h2" variant="subtitle2" sx={{ fontWeight: 700 }}>
              {title}
            </Typography>
            <HelpTip title={t('marketing.analytics.trendHelp')} />
          </Stack>
          <Link component={RouterLink} to={DASHBOARD_LINKS.analyticsOverview} variant="body2" sx={{ flexShrink: 0 }}>
            {t('marketing.dashboard.openAnalytics')}
          </Link>
        </Stack>
        {empty ? (
          <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="dashboard-trend-empty">
            {t('marketing.dashboard.trendEmpty')}
          </Typography>
        ) : (
          <>
            <LineTrendChart labels={labels} series={series} ariaLabel={title} testId="dashboard-trend-chart" />
            <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mt: 1 }} data-testid="dashboard-trend-totals">
              {t('marketing.dashboard.trendTotals', {
                vars: {
                  days: figures.count(days.length),
                  engagement: figures.count(totals.engagement),
                  leads: figures.count(totals.leads),
                  clicks: figures.count(totals.clicks),
                },
              })}
            </Typography>
          </>
        )}
      </CardContent>
    </Card>
  );
}
