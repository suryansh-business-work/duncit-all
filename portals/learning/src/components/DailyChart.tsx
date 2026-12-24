import { useMemo, useState } from 'react';
import { Box, Button, Collapse, List, ListItem, ListItemText, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { BarElement, CategoryScale, Chart as ChartJS, Legend, LinearScale, Tooltip, type ChartOptions } from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { parseISO } from 'date-fns';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { categoryAxis, chartSeriesColor, chartTooltip, valueAxis } from '@duncit/ui';
import { formatMinutes } from '../lib/format';
import type { LearningDailyPoint } from '../lib/types';

// Chart.js keeps one global registry: everything this bar chart draws.
ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

/** A theme size (a number or '8px') as the pixel number Chart.js wants. */
const px = (size: string | number): number => Number.parseFloat(String(size));

export interface DailyChartProps {
  days: readonly LearningDailyPoint[];
  /** Draw the minutes watched at more than 2x as their own colour (the manager's report). */
  showFast?: boolean;
  /** The chart's heading, also its name for screen readers. */
  title: string;
}

/**
 * Minutes watched per day as bars, with the same figures as a list underneath
 * (shown on request) so the chart is never the only way to read them.
 */
export default function DailyChart({ days, showFast = false, title }: Readonly<DailyChartProps>) {
  const theme = useTheme();
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const [asList, setAsList] = useState(false);
  const total = days.reduce((sum, day) => sum + day.minutes, 0);
  const activeDays = days.filter((day) => day.minutes > 0).length;

  const data = useMemo(() => {
    const labels = days.map((day) => formatDate(parseISO(day.date)));
    const bar = { borderRadius: px(theme.shape.borderRadius), maxBarThickness: px(theme.spacing(4)) };
    if (!showFast) {
      return { labels, datasets: [{ label: t('learning.chart.minutes'), data: days.map((day) => day.minutes), backgroundColor: chartSeriesColor(theme, 0), ...bar }] };
    }
    return {
      labels,
      datasets: [
        { label: t('learning.chart.normalMinutes'), data: days.map((day) => Math.max(0, day.minutes - day.fast_minutes)), backgroundColor: chartSeriesColor(theme, 0), stack: 'minutes', ...bar },
        { label: t('learning.chart.fastMinutes'), data: days.map((day) => day.fast_minutes), backgroundColor: chartSeriesColor(theme, 1), stack: 'minutes', ...bar },
      ],
    };
  }, [days, showFast, theme, t, formatDate]);

  const options = useMemo<ChartOptions<'bar'>>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: {
        legend: { display: showFast, position: 'top', align: 'start', labels: { color: theme.palette.text.secondary, boxWidth: px(theme.spacing(1.25)), boxHeight: px(theme.spacing(1.25)), usePointStyle: true } },
        tooltip: { ...chartTooltip(theme), callbacks: { label: (item) => `${item.dataset.label ?? ''}: ${formatMinutes(item.parsed.y ?? 0)}` } },
      },
      scales: { x: { ...categoryAxis(theme), stacked: showFast }, y: { ...valueAxis(theme, formatMinutes), stacked: showFast } },
    }),
    [theme, showFast],
  );

  if (total <= 0) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary', py: 4, textAlign: 'center' }} data-testid="daily-chart-empty">
        {t('learning.chart.empty')}
      </Typography>
    );
  }
  const summary = t('learning.chart.summary', { vars: { title, total: formatMinutes(total), days: activeDays } });
  return (
    <Box>
      <Box sx={{ position: 'relative', height: theme.spacing(32) }} data-testid="daily-chart">
        <Bar data={data} options={options} role="img" aria-label={summary} />
      </Box>
      <Button size="small" onClick={() => setAsList((open) => !open)} aria-expanded={asList} sx={{ mt: 1 }}>
        {asList ? t('learning.chart.hideList') : t('learning.chart.showList')}
      </Button>
      <Collapse in={asList} unmountOnExit>
        <List dense aria-label={title} data-testid="daily-chart-list">
          {days.map((day) => (
            <ListItem key={day.date} disableGutters>
              <ListItemText
                primary={formatDate(parseISO(day.date))}
                secondary={t('learning.chart.dayLine', { vars: { minutes: formatMinutes(day.minutes), completed: day.videos_completed } })}
              />
            </ListItem>
          ))}
        </List>
      </Collapse>
    </Box>
  );
}
