import type { Theme } from '@mui/material/styles';
import type { ChartOptions } from 'chart.js';

/**
 * How the portal draws a day-by-day bar chart: legend top left, at most a dozen
 * day labels, whole counts up the side, one tooltip for the whole day. Stacked
 * when the bars add up to one total.
 */
export function dailyBarOptions(theme: Theme, stacked: boolean): ChartOptions<'bar'> {
  const color = theme.palette.text.secondary;
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    interaction: { mode: 'index', intersect: false },
    plugins: { legend: { position: 'top', align: 'start', labels: { color, boxWidth: 10, boxHeight: 10, usePointStyle: true } } },
    scales: {
      x: { stacked, grid: { display: false }, ticks: { color, maxTicksLimit: 12, autoSkip: true, maxRotation: 0 } },
      y: { stacked, beginAtZero: true, grid: { color: theme.palette.divider }, border: { display: false }, ticks: { color, maxTicksLimit: 5, precision: 0 } },
    },
  };
}
