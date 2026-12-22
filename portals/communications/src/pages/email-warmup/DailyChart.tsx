import { useMemo } from 'react';
import { Box, Card, CardContent, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { CategoryScale, Chart as ChartJS, Filler, Legend, LineElement, LinearScale, PointElement, Tooltip, type ChartData, type ChartOptions } from 'chart.js';
import { Line } from 'react-chartjs-2';
import { formatDate, useTranslation } from '@duncit/app-settings';
import { categoryAxis, lineTrendDataset, lineTrendOptions, valueAxis } from '@duncit/ui';
import type { WarmupDashboardData } from './queries';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip, Legend);

const plain = (value: number) => value.toLocaleString();

/** Sent, delivered and spam per day: the ramp and whether it is landing. */
export default function DailyChart({ daily }: Readonly<{ daily: WarmupDashboardData['daily'] }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const data = useMemo<ChartData<'line'>>(
    () => ({
      labels: daily.map((point) => formatDate(point.date)),
      datasets: [
        { ...lineTrendDataset(theme, 0, false), label: t('emailWarmup.chart.sent'), data: daily.map((p) => p.sent) },
        { ...lineTrendDataset(theme, 2, false), label: t('emailWarmup.chart.inbox'), data: daily.map((p) => p.inbox) },
        { ...lineTrendDataset(theme, 4, false), label: t('emailWarmup.chart.spam'), data: daily.map((p) => p.spam) },
      ],
    }),
    [daily, theme, t]
  );
  const options = useMemo<ChartOptions<'line'>>(
    () => ({ ...lineTrendOptions(theme, false), scales: { x: categoryAxis(theme, 7), y: valueAxis(theme, plain) } }),
    [theme]
  );
  const empty = daily.every((p) => p.sent === 0);
  return (
    <Card sx={{ flex: 2, minWidth: 320 }}>
      <CardContent>
        <Typography variant="subtitle2" gutterBottom>
          {t('emailWarmup.chart.title')}
        </Typography>
        <Box sx={{ position: 'relative', minHeight: (th) => th.spacing(28) }}>
          {empty ? (
            <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="warmup-chart-empty">
              {t('emailWarmup.chart.empty')}
            </Typography>
          ) : (
            <Line data={data} options={options} aria-label={t('emailWarmup.chart.title')} role="img" />
          )}
        </Box>
      </CardContent>
    </Card>
  );
}
