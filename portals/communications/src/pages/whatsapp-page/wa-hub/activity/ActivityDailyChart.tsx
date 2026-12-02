import { useMemo } from 'react';
import { Box } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { BarElement, CategoryScale, Chart as ChartJS, Legend, LinearScale, Tooltip, type ChartOptions } from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { formatDay, useTranslation } from '@duncit/app-settings';
import { SectionCard, chartSeriesColor } from '@duncit/ui';
import type { Activity } from '../queries';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

/** Messages sent a day, OpenWA and AiSensy stacked: the shape of the period at a glance. */
export default function ActivityDailyChart({ days }: Readonly<{ days: Activity['daily'] }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const data = useMemo(
    () => ({
      labels: days.map((day) => formatDay(day.day)),
      datasets: [
        { label: t('marketing.waHub.provider.OPENWA'), data: days.map((day) => day.openwa), backgroundColor: chartSeriesColor(theme, 0), borderRadius: 2 },
        { label: t('marketing.waHub.provider.AISENSY'), data: days.map((day) => day.aisensy), backgroundColor: chartSeriesColor(theme, 2), borderRadius: 2 },
      ],
    }),
    [days, t, theme],
  );
  const options = useMemo<ChartOptions<'bar'>>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      interaction: { mode: 'index', intersect: false },
      plugins: { legend: { position: 'top', align: 'start', labels: { color: theme.palette.text.secondary, boxWidth: 10, boxHeight: 10, usePointStyle: true } } },
      scales: {
        x: { stacked: true, grid: { display: false }, ticks: { color: theme.palette.text.secondary, maxTicksLimit: 12, autoSkip: true, maxRotation: 0 } },
        y: { stacked: true, beginAtZero: true, grid: { color: theme.palette.divider }, border: { display: false }, ticks: { color: theme.palette.text.secondary, maxTicksLimit: 5, precision: 0 } },
      },
    }),
    [theme],
  );
  return (
    <SectionCard title={t('marketing.waHub.daily')}>
      <Box sx={{ height: 260, position: 'relative' }} data-testid="wa-hub-daily-chart">
        <Bar data={data} options={options} aria-label={t('marketing.waHub.daily')} role="img" />
      </Box>
    </SectionCard>
  );
}
