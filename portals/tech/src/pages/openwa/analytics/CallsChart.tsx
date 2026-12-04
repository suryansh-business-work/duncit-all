import { useMemo } from 'react';
import { Box, Card, CardContent, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { CategoryScale, Chart as ChartJS, Filler, Legend, LinearScale, LineElement, PointElement, Tooltip, type ChartData, type ChartOptions } from 'chart.js';
import { Line } from 'react-chartjs-2';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { categoryAxis, chartTooltip, lineTrendDataset, lineTrendOptions, valueAxis } from '@duncit/ui';
import type { AnalyticsView } from '../queries';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip, Legend);

/** Gateway calls a day, split into answered, refused and failed, on the console's shared trend frame. */
export default function CallsChart({ days }: Readonly<{ days: AnalyticsView['calls_by_day'] }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { formatDay } = useDateFormat();
  const title = t('openwa.analytics.callsByDay');
  const data = useMemo<ChartData<'line'>>(
    () => ({
      labels: days.map((day) => formatDay(day.day)),
      datasets: [
        { label: t('openwa.analytics.ok'), data: days.map((day) => day.ok), ...lineTrendDataset(theme, 0, false) },
        { label: t('openwa.analytics.refused'), data: days.map((day) => day.refused), ...lineTrendDataset(theme, 1, false) },
        { label: t('openwa.analytics.failed'), data: days.map((day) => day.failed), ...lineTrendDataset(theme, 2, false) },
      ],
    }),
    [days, formatDay, t, theme]
  );
  const options = useMemo<ChartOptions<'line'>>(() => {
    const base = lineTrendOptions(theme, false);
    return { ...base, plugins: { ...base.plugins, tooltip: chartTooltip(theme) }, scales: { x: categoryAxis(theme), y: valueAxis(theme, String) } };
  }, [theme]);
  return (
    <Card variant="outlined">
      <CardContent>
        <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700, mb: 1 }}>
          {title}
        </Typography>
        {days.length === 0 ? (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('openwa.analytics.noCalls')}
          </Typography>
        ) : (
          <Box sx={{ height: 260, position: 'relative' }}>
            <Line data={data} options={options} role="img" aria-label={t('openwa.analytics.chartLabel', { vars: { days: days.length } })} />
          </Box>
        )}
      </CardContent>
    </Card>
  );
}
