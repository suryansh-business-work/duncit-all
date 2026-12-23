import { useMemo } from 'react';
import { Box } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import type { ChartData, ChartOptions } from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { categoryAxis, chartSeriesColor, chartTooltip, valueAxis } from '@duncit/ui';
import { formatCount } from '@duncit/utils';
import './chart-setup';

interface Props {
  labels: readonly string[];
  series: ReadonlyArray<{ label: string; data: readonly number[] }>;
  ariaLabel: string;
  /** Fill the panel it sits in (a dashboard widget) instead of the fixed drawer height. */
  fill?: boolean;
}

const CHART_HEIGHT = 220;

/** Counts as bars (over time, or one group per kind), one colour per series, with whole-number ticks. */
export default function CountBars({ labels, series, ariaLabel, fill = false }: Readonly<Props>) {
  const theme = useTheme();
  const data = useMemo<ChartData<'bar'>>(
    () => ({
      labels: [...labels],
      datasets: series.map((item, index) => ({
        label: item.label,
        data: [...item.data],
        backgroundColor: chartSeriesColor(theme, index),
        borderRadius: 4,
        maxBarThickness: 32,
      })),
    }),
    [labels, series, theme]
  );
  const options = useMemo<ChartOptions<'bar'>>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: series.length > 1, labels: { color: theme.palette.text.secondary } },
        tooltip: { ...chartTooltip(theme), callbacks: { label: (item) => `${item.dataset.label ?? ''}: ${formatCount(item.parsed.y ?? 0)}` } },
      },
      scales: { x: categoryAxis(theme), y: valueAxis(theme, formatCount) },
    }),
    [series.length, theme]
  );
  return (
    <Box sx={fill ? { position: 'relative', height: '100%', minHeight: CHART_HEIGHT } : { height: CHART_HEIGHT }}>
      <Bar data={data} options={options} aria-label={ariaLabel} role="img" />
    </Box>
  );
}
