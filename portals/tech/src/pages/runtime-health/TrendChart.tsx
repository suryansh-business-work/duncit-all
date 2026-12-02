import { useMemo } from 'react';
import { Box, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { BarElement, CategoryScale, Chart as ChartJS, Legend, LinearScale, Tooltip, type ChartOptions } from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { SectionCard } from '@duncit/ui';
import type { RuntimeHealthTrendPoint } from './queries';

ChartJS.register(BarElement, CategoryScale, LinearScale, Tooltip, Legend);

/** A daily bucket ('2026-12-02') is shown as is; an hourly one as a local date and time. */
const bucketLabel = (bucket: string) => (bucket.length > 10 ? formatDateTime(bucket) : bucket);

/** Errors and crashes per hour (or per day for long windows). */
export default function TrendChart({ points }: Readonly<{ points: RuntimeHealthTrendPoint[] }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const data = useMemo(
    () => ({
      labels: points.map((p) => bucketLabel(p.bucket)),
      datasets: [
        { label: t('tech.runtimeHealth.seriesErrors'), data: points.map((p) => p.errors), backgroundColor: theme.palette.warning.main },
        { label: t('tech.runtimeHealth.seriesCrashes'), data: points.map((p) => p.crashes), backgroundColor: theme.palette.error.main },
      ],
    }),
    [points, t, theme],
  );
  const options = useMemo<ChartOptions<'bar'>>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      scales: {
        x: { grid: { display: false }, ticks: { color: theme.palette.text.secondary, maxTicksLimit: 12, maxRotation: 0 } },
        y: { beginAtZero: true, grid: { color: theme.palette.divider }, ticks: { color: theme.palette.text.secondary, precision: 0 } },
      },
    }),
    [theme],
  );

  return (
    <SectionCard title={t('tech.runtimeHealth.trendTitle')} subtitle={t('tech.runtimeHealth.trendSubtitle')}>
      <Box sx={{ height: 240, position: 'relative' }} data-testid="runtime-trend">
        {points.length === 0 ? (
          <Typography variant="body2" sx={{ color: 'text.secondary', pt: 8, textAlign: 'center' }}>
            {t('tech.runtimeHealth.trendEmpty')}
          </Typography>
        ) : (
          <Bar data={data} options={options} aria-label={t('tech.runtimeHealth.trendTitle')} role="img" />
        )}
      </Box>
    </SectionCard>
  );
}
