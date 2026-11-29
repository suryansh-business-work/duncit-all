import { useMemo } from 'react';
import { Box, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { ArcElement, Chart as ChartJS, Legend, Tooltip, type ChartOptions } from 'chart.js';
import { Doughnut } from 'react-chartjs-2';
import { useTranslation } from '@duncit/shell';
import { chartSeriesColor, chartTooltip, SectionCard } from '@duncit/ui';
import { formatCount } from '../../lib/format';

// Chart.js keeps one global registry; this is everything a doughnut with a legend draws.
ChartJS.register(ArcElement, Tooltip, Legend);

/** One slice: what it is (already in the reader's language) and how many files it holds. */
export interface Slice {
  key: string;
  label: string;
  value: number;
}

interface BucketDoughnutProps {
  title: string;
  slices: readonly Slice[];
  testId: string;
}

/** A share chart — files by kind, by store, by AI audit risk. An empty split says so instead. */
export default function BucketDoughnut({ title, slices, testId }: Readonly<BucketDoughnutProps>) {
  const { t, locale } = useTranslation();
  const theme = useTheme();
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  const data = useMemo(
    () => ({
      labels: slices.map((slice) => slice.label),
      datasets: [
        {
          data: slices.map((slice) => slice.value),
          backgroundColor: slices.map((_slice, index) => chartSeriesColor(theme, index)),
          borderColor: theme.palette.background.paper,
          borderWidth: 2,
        },
      ],
    }),
    [slices, theme],
  );
  const options = useMemo<ChartOptions<'doughnut'>>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      cutout: '62%',
      plugins: {
        legend: {
          position: 'bottom',
          labels: { color: theme.palette.text.secondary, boxWidth: 10, boxHeight: 10, usePointStyle: true },
        },
        tooltip: chartTooltip(theme),
      },
    }),
    [theme],
  );
  const summary = slices
    .map((slice) => t('uploads.dashboard.sliceSummary', { vars: { label: slice.label, files: formatCount(slice.value, locale) } }))
    .join(', ');

  return (
    <SectionCard title={title}>
      {total === 0 ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid={`${testId}-empty`}>
          {t('uploads.dashboard.chartEmpty')}
        </Typography>
      ) : (
        <Box sx={{ height: 240, position: 'relative' }} data-testid={testId}>
          <Doughnut data={data} options={options} role="img" aria-label={`${title}: ${summary}`} />
        </Box>
      )}
    </SectionCard>
  );
}
