import { useMemo } from 'react';
import { Box } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { BarElement, CategoryScale, Chart as ChartJS, LinearScale, Tooltip, type ChartOptions } from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { categoryAxis, chartSeriesColor, chartTooltip, SectionCard, valueAxis } from '@duncit/ui';
import { formatBytes } from '@duncit/utils';
import type { DashboardDay } from './queries';

// Chart.js keeps one global registry; this is everything a single-series bar chart draws.
ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip);

/** The tooltip line for one day's bar: its size, in the reader's units. */
export const bytesTooltipLabel = (item: { raw: unknown }) => formatBytes(Number(item.raw));

/** How much was uploaded each day of the window, in bytes. */
export default function BytesChart({ days }: Readonly<{ days: readonly DashboardDay[] }>) {
  const { t } = useTranslation();
  const { formatDay } = useDateFormat();
  const theme = useTheme();
  const data = useMemo(
    () => ({
      labels: days.map((day) => formatDay(day.date)),
      datasets: [
        {
          label: t('uploads.dashboard.seriesBytes'),
          data: days.map((day) => day.bytes),
          backgroundColor: chartSeriesColor(theme, 2),
          borderRadius: 2,
        },
      ],
    }),
    [days, formatDay, t, theme],
  );
  const options = useMemo<ChartOptions<'bar'>>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: {
        legend: { display: false },
        tooltip: { ...chartTooltip(theme), callbacks: { label: bytesTooltipLabel } },
      },
      scales: { x: categoryAxis(theme), y: valueAxis(theme, formatBytes) },
    }),
    [theme],
  );
  const total = days.reduce((sum, day) => sum + day.bytes, 0);
  const summary = t('uploads.dashboard.bytesSummary', { vars: { size: formatBytes(total), days: days.length } });

  return (
    <SectionCard title={t('uploads.dashboard.bytesTitle')}>
      <Box sx={{ height: 260, position: 'relative' }} data-testid="uploads-bytes-chart">
        <Bar data={data} options={options} role="img" aria-label={summary} />
      </Box>
    </SectionCard>
  );
}
