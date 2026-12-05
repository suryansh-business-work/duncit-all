import { useMemo } from 'react';
import { Box, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { CategoryScale, Chart as ChartJS, Filler, Legend, LineElement, LinearScale, PointElement, Tooltip, type ChartData, type ChartOptions } from 'chart.js';
import { Line } from 'react-chartjs-2';
import { formatDate, formatTime } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { categoryAxis, chartTooltip, lineTrendDataset, lineTrendOptions, valueAxis } from '@duncit/ui';
import type { LiveUsersDashboard } from './documents';
import { count } from './format';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip, Legend);

/** A bucket's label: the hour for today and the last 24 hours, the day (or month's first day) otherwise. */
export const bucketLabel = (at: string, granularity: LiveUsersDashboard['granularity']) =>
  granularity === 'HOUR' ? formatTime(at) : formatDate(at);

/** New registrations per bucket and the running total, on two scales so a small day still shows against a large base. */
export default function GrowthChart({ dashboard }: Readonly<{ dashboard: LiveUsersDashboard }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { growth, granularity } = dashboard;

  const data = useMemo<ChartData<'line'>>(
    () => ({
      labels: growth.map((point) => bucketLabel(point.at, granularity)),
      datasets: [
        { ...lineTrendDataset(theme, 0, false), label: t('admin.liveUsers.growth.newUsers'), data: growth.map((point) => point.new_users), yAxisID: 'y' },
        { ...lineTrendDataset(theme, 2, false), label: t('admin.liveUsers.growth.cumulative'), data: growth.map((point) => point.cumulative), yAxisID: 'total' },
      ],
    }),
    [growth, granularity, theme, t]
  );
  const options = useMemo<ChartOptions<'line'>>(
    () => ({
      ...lineTrendOptions(theme, false),
      plugins: {
        ...lineTrendOptions(theme, false).plugins,
        tooltip: { ...chartTooltip(theme), callbacks: { label: (item) => `${item.dataset.label}: ${count(item.parsed.y)}` } },
      },
      scales: {
        x: categoryAxis(theme, 8),
        y: { ...valueAxis(theme, count), position: 'left' },
        total: { ...valueAxis(theme, count), position: 'right', beginAtZero: false, grid: { display: false } },
      },
    }),
    [theme]
  );

  const empty = growth.every((point) => point.new_users === 0);
  return (
    <Box sx={{ position: 'relative', height: '100%', minHeight: (theme) => theme.spacing(28) }} data-testid="live-growth">
      {empty ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="live-growth-empty">
          {t('admin.liveUsers.growth.empty')}
        </Typography>
      ) : (
        <Line data={data} options={options} aria-label={t('admin.liveUsers.growth.title')} role="img" />
      )}
    </Box>
  );
}
