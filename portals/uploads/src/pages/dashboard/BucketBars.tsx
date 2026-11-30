import { useMemo } from 'react';
import { Box, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { BarElement, CategoryScale, Chart as ChartJS, LinearScale, Tooltip, type ChartOptions } from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { useTranslation } from '@duncit/shell';
import { categoryAxis, chartSeriesColor, chartTooltip, SectionCard, valueAxis } from '@duncit/ui';
import { formatCount } from '../../lib/format';
import type { Slice } from './BucketDoughnut';

// Chart.js keeps one global registry; this is everything a horizontal bar chart draws.
ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip);

interface BucketBarsProps {
  title: string;
  slices: readonly Slice[];
  testId: string;
  /** Which palette entry the bars are drawn in, so two charts side by side differ. */
  colorIndex: number;
}

/** Files per surface or per source, largest first — bars read better than slices past five values. */
export default function BucketBars({ title, slices, testId, colorIndex }: Readonly<BucketBarsProps>) {
  const { t, locale } = useTranslation();
  const theme = useTheme();
  const sorted = useMemo(() => [...slices].sort((a, b) => b.value - a.value), [slices]);
  const data = useMemo(
    () => ({
      labels: sorted.map((slice) => slice.label),
      datasets: [
        {
          label: t('uploads.dashboard.seriesFiles'),
          data: sorted.map((slice) => slice.value),
          backgroundColor: chartSeriesColor(theme, colorIndex),
          borderRadius: 2,
        },
      ],
    }),
    [sorted, t, theme, colorIndex],
  );
  const options = useMemo<ChartOptions<'bar'>>(
    () => ({
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: { legend: { display: false }, tooltip: chartTooltip(theme) },
      scales: { x: valueAxis(theme, (value) => formatCount(value, locale)), y: categoryAxis(theme) },
    }),
    [theme, locale],
  );
  const summary = sorted
    .map((slice) => t('uploads.dashboard.sliceSummary', { vars: { label: slice.label, files: formatCount(slice.value, locale) } }))
    .join(', ');

  return (
    <SectionCard title={title}>
      {sorted.length === 0 ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid={`${testId}-empty`}>
          {t('uploads.dashboard.chartEmpty')}
        </Typography>
      ) : (
        <Box sx={{ height: 240, position: 'relative' }} data-testid={testId}>
          <Bar data={data} options={options} role="img" aria-label={`${title}: ${summary}`} />
        </Box>
      )}
    </SectionCard>
  );
}
