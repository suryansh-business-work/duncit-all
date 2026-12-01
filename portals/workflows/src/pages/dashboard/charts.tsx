import { useMemo } from 'react';
import { Box } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { CategoryScale, Chart as ChartJS, Filler, Legend, LinearScale, LineElement, PointElement, Tooltip, type ChartOptions } from 'chart.js';
import { Line } from 'react-chartjs-2';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { categoryAxis, chartTooltip, lineTrendDataset, lineTrendOptions, valueAxis } from '@duncit/ui';
import { formatCount } from '../../lib/format';
import type { Day, Totals } from '../../lib/types';

// Chart.js keeps one global registry; this is everything a trend line with a legend draws.
ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip, Legend);

interface Series {
  label: string;
  values: number[];
}

function TrendChart({ days, series, summary }: Readonly<{ days: readonly Day[]; series: readonly Series[]; summary: string }>) {
  const { locale } = useTranslation();
  const { formatDay } = useDateFormat();
  const theme = useTheme();
  const data = useMemo(() => ({ labels: days.map((day) => formatDay(day.date)), datasets: series.map((row, index) => ({ label: row.label, data: row.values, ...lineTrendDataset(theme, index, false) })) }), [days, formatDay, series, theme]);
  const options = useMemo<ChartOptions<'line'>>(() => {
    const base = lineTrendOptions(theme, false);
    return { ...base, plugins: { ...base.plugins, tooltip: chartTooltip(theme) }, scales: { x: categoryAxis(theme), y: valueAxis(theme, (value) => formatCount(value, locale)) } };
  }, [theme, locale]);
  return (
    <Box sx={{ height: '100%', minHeight: 200, position: 'relative' }}>
      <Line data={data} options={options} role="img" aria-label={summary} />
    </Box>
  );
}

/** What the runs of each day came to. */
export function RunsChart({ days, totals }: Readonly<{ days: readonly Day[]; totals: Totals }>) {
  const { t, locale } = useTranslation();
  const series = useMemo(
    () => [
      { label: t('workflows.dashboard.seriesOk'), values: days.map((day) => day.succeeded) },
      { label: t('workflows.dashboard.seriesFailed'), values: days.map((day) => day.failed) },
      { label: t('workflows.dashboard.seriesStopped'), values: days.map((day) => day.stopped) },
    ],
    [days, t]
  );
  const summary = t('workflows.dashboard.runsSummary', { vars: { runs: formatCount(totals.runs, locale), days: days.length, ok: formatCount(totals.succeeded, locale), failed: formatCount(totals.failed, locale) } });
  return <TrendChart days={days} series={series} summary={summary} />;
}

/** How long a run took on average, in seconds. */
export function TimeChart({ days }: Readonly<{ days: readonly Day[] }>) {
  const { t } = useTranslation();
  const series = useMemo(() => [{ label: t('workflows.dashboard.seriesTime'), values: days.map((day) => Math.round(day.average_ms / 100) / 10) }], [days, t]);
  return <TrendChart days={days} series={series} summary={t('workflows.dashboard.timeChart')} />;
}
