import { useMemo, useState } from 'react';
import { Card, CardContent, Stack, Typography, useTheme } from '@mui/material';
import { LineChart } from '@mui/x-charts/LineChart';
import {
  clubAdminSeriesLabels,
  clubAdminTrendSeries,
  type ClubAdminTrendKey,
  type ClubAdminTrendPoint,
} from '@duncit/utils';
import PillChips from '../../components/club-admin/PillChips';
import { useTranslation } from '../../i18n/useTranslation';

const CHART_HEIGHT = 220;

interface Props {
  trend: ClubAdminTrendPoint[];
}

/**
 * The monthly trend, one line at a time: the four series share an x-axis but
 * not a scale (revenue in rupees beside pod counts), so on a phone each takes
 * the chart in turn, picked from the pill row. The Partners console overlays
 * them; the series, their order and their colours are the same.
 */
export default function DashboardTrendCard({ trend }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [active, setActive] = useState<ClubAdminTrendKey>('pods');
  const options = useMemo(() => {
    const labels = clubAdminSeriesLabels(t);
    return clubAdminTrendSeries.map((item) => ({ value: item.key, label: labels[item.key] }));
  }, [t]);
  const series = clubAdminTrendSeries.find((item) => item.key === active);
  const activeLabel = options.find((item) => item.value === active)?.label ?? '';
  const color = theme.palette[series?.palette ?? 'primary'].main;
  const hasData = trend.length >= 2;

  return (
    <Card data-testid="dashboard-trend-card">
      <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
        <Stack spacing={1.5}>
          <Typography
              data-testid="dashboard-trend-card-title"
              component="h2"
              sx={{ fontSize: '1.1875rem', fontWeight: 700 }}
            >
              {t('clubAdmin.dashboard.monthlyTrend')}
            </Typography>
            <PillChips
              label={t('clubAdmin.dashboard.monthlyTrend')}
              showLabel={false}
              options={options}
              value={active}
              onChange={setActive}
            />
            {hasData ? (
              <LineChart
                height={CHART_HEIGHT}
                xAxis={[{ scaleType: 'point', data: trend.map((point) => point.label) }]}
                series={[
                  {
                    data: trend.map((point) => point[active]),
                    label: activeLabel,
                    color,
                    showMark: true,
                  },
                ]}
                hideLegend
                aria-label={t('clubAdmin.dashboard.monthlyTrendChart')}
              />
            ) : (
              <Typography data-testid="dashboard-trend-card-empty" variant="body2" sx={{ color: 'text.secondary' }}>
                {t('clubAdmin.dashboard.trendEmpty')}
              </Typography>
            )}
          </Stack>
        </CardContent>
    </Card>
  );
}
