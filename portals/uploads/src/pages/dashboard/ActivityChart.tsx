import { useMemo } from 'react';
import { Box } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import {
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
  type ChartOptions,
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { categoryAxis, chartTooltip, lineTrendDataset, lineTrendOptions, SectionCard, valueAxis } from '@duncit/ui';
import { formatCount } from '../../lib/format';
import type { DashboardDay } from './queries';

// Chart.js keeps one global registry; this is everything a trend line with a legend draws.
ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip, Legend);

/** Files uploaded beside files deleted, one point per day of the window. */
export default function ActivityChart({ days }: Readonly<{ days: readonly DashboardDay[] }>) {
  const { t, locale } = useTranslation();
  const { formatDay } = useDateFormat();
  const theme = useTheme();
  const data = useMemo(
    () => ({
      labels: days.map((day) => formatDay(day.date)),
      datasets: [
        { label: t('uploads.dashboard.seriesUploads'), data: days.map((day) => day.uploads), ...lineTrendDataset(theme, 0, false) },
        { label: t('uploads.dashboard.seriesDeletes'), data: days.map((day) => day.deletes), ...lineTrendDataset(theme, 1, false) },
      ],
    }),
    [days, formatDay, t, theme],
  );
  const options = useMemo<ChartOptions<'line'>>(() => {
    const base = lineTrendOptions(theme, false);
    return {
      ...base,
      plugins: { ...base.plugins, tooltip: chartTooltip(theme) },
      scales: { x: categoryAxis(theme), y: valueAxis(theme, (value) => formatCount(value, locale)) },
    };
  }, [theme, locale]);
  const uploads = days.reduce((sum, day) => sum + day.uploads, 0);
  const deletes = days.reduce((sum, day) => sum + day.deletes, 0);
  const summary = t('uploads.dashboard.activitySummary', {
    vars: { uploads: formatCount(uploads, locale), deletes: formatCount(deletes, locale), days: days.length },
  });

  return (
    <SectionCard title={t('uploads.dashboard.activityTitle')}>
      <Box sx={{ height: 260, position: 'relative' }} data-testid="uploads-activity-chart">
        <Line data={data} options={options} role="img" aria-label={summary} />
      </Box>
    </SectionCard>
  );
}
