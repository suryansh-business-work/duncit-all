import { Box, Card, CardContent, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  LinearScale,
  Tooltip,
  type ChartOptions,
} from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { format, parseISO } from 'date-fns';
import { useTranslation } from '@duncit/shell';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip);

interface Props {
  trend: Array<{ date: string; count: number }>;
  loading: boolean;
  /** Another daily series on the same chart (money collected); pods created when omitted. */
  title?: string;
  hint?: string;
  emptyText?: string;
  /** How a value reads on the axis and in the tooltip (₹ for money). */
  formatValue?: (value: number) => string;
  tone?: 'secondary' | 'success';
}

/** One bar per day — how many pods were created (is supply growing or stalling?), or what they took. */
export default function PodTrendChart({
  trend,
  loading,
  title,
  hint,
  emptyText,
  formatValue = String,
  tone = 'secondary',
}: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const hasData = trend.some((day) => day.count > 0);
  const heading = title ?? t('admin.podsDashboard.podsCreated');

  const data = {
    labels: trend.map((day) => format(parseISO(day.date), 'd MMM')),
    datasets: [
      {
        label: heading,
        data: trend.map((day) => day.count),
        backgroundColor: theme.palette[tone].main,
        borderRadius: 6,
        maxBarThickness: 18,
      },
    ],
  };

  const options: ChartOptions<'bar'> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: theme.palette.background.paper,
        titleColor: theme.palette.text.primary,
        bodyColor: theme.palette.text.primary,
        borderColor: theme.palette.divider,
        borderWidth: 1,
        callbacks: { label: (item) => `${heading}: ${formatValue(Number(item.raw))}` },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        // A year of daily bars would print a wall of dates; the chart still
        // holds every day, the axis just names a handful of them.
        ticks: { color: theme.palette.text.secondary, maxTicksLimit: 12, autoSkip: true },
      },
      y: {
        beginAtZero: true,
        grid: { color: theme.palette.divider },
        ticks: { color: theme.palette.text.secondary, precision: 0, callback: (value) => formatValue(Number(value)) },
      },
    },
  };

  return (
    <Card variant="outlined" sx={{ borderRadius: 3 }}>
      <CardContent>
        <Typography variant="subtitle1" sx={{ fontWeight: 900 }}>
          {heading}
        </Typography>
        <Typography variant="caption" sx={{
          color: "text.secondary"
        }}>
          {hint ?? t('admin.podsDashboard.trendHint')}
        </Typography>
        <Box sx={{ height: 260, mt: 2 }}>
          {hasData ? (
            <Bar data={data} options={options} role="img" aria-label={heading} />
          ) : (
            <Typography
              sx={{
                color: "text.secondary",
                pt: 4
              }}>
              {loading ? t('admin.podsDashboard.loadingTrend') : (emptyText ?? t('admin.podsDashboard.noneCreated'))}
            </Typography>
          )}
        </Box>
      </CardContent>
    </Card>
  );
}
