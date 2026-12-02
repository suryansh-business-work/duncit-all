import { useMemo } from 'react';
import { Box } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import type { ChartData, ChartOptions } from 'chart.js';
import { Line } from 'react-chartjs-2';
import { lineTrendDataset, lineTrendOptions } from '@duncit/ui';
import { categoryAxis, chartTooltip, valueAxis } from '../../entity-analytics/chart-theme';
import { asCount } from './format';

export interface CountSeries {
  /** Translated legend label. */
  label: string;
  values: readonly number[];
}

interface Props {
  /** Already formatted bucket labels. */
  labels: readonly string[];
  series: readonly CountSeries[];
  ariaLabel: string;
  testId: string;
}

/** Counts over time on the console's shared trend frame (up to three series). */
export default function CountLineChart({ labels, series, ariaLabel, testId }: Readonly<Props>) {
  const theme = useTheme();
  const single = series.length === 1;
  const data = useMemo<ChartData<'line'>>(
    () => ({
      labels: [...labels],
      datasets: series.map((one, index) => ({ label: one.label, data: [...one.values], ...lineTrendDataset(theme, index, single) })),
    }),
    [labels, series, theme, single]
  );
  const options = useMemo<ChartOptions<'line'>>(() => {
    const base = lineTrendOptions(theme, single);
    return {
      ...base,
      plugins: {
        ...base.plugins,
        tooltip: { ...chartTooltip(theme), callbacks: { label: (item) => `${item.dataset.label ?? ''}: ${asCount(item.parsed.y)}` } },
      },
      scales: { x: categoryAxis(theme), y: valueAxis(theme, (value) => asCount(value)) },
    };
  }, [theme, single]);
  return (
    <Box sx={{ height: 260, position: 'relative' }} data-testid={testId}>
      <Line data={data} options={options} role="img" aria-label={ariaLabel} />
    </Box>
  );
}
