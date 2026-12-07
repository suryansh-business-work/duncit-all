import { Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { CategoryScale, Chart as ChartJS, Filler, Legend, LinearScale, LineElement, PointElement, Tooltip } from 'chart.js';
import { Line } from 'react-chartjs-2';
import { formatDate } from '@duncit/app-settings';

ChartJS.register(CategoryScale, LinearScale, LineElement, PointElement, Filler, Tooltip, Legend);

export interface DailySeries {
  label: string;
  /** One count per day, in the same order as `dates`. */
  data: number[];
  /** Which theme colour draws the line. */
  tone: 'primary' | 'secondary';
}

interface Props {
  /** YYYY-MM-DD, oldest first. */
  dates: string[];
  series: DailySeries[];
  /** Names the chart for screen readers; each series' total is added to it. */
  title: string;
  emptyText: string;
  testId?: string;
}

/** A day-by-day line chart in the theme's colours; an empty period says so instead of drawing flat lines. */
export default function DailyLineChart({ dates, series, title, emptyText, testId }: Readonly<Props>) {
  const theme = useTheme();
  const hasData = series.some((s) => s.data.some((n) => n > 0));
  if (!hasData) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary', py: 4, textAlign: 'center' }} data-testid={testId ? `${testId}-empty` : undefined}>
        {emptyText}
      </Typography>
    );
  }

  const data = {
    labels: dates.map((date) => formatDate(date)),
    datasets: series.map((s) => ({
      label: s.label,
      data: s.data,
      borderColor: theme.palette[s.tone].main,
      backgroundColor: theme.palette[s.tone].main,
      pointRadius: 2,
      tension: 0.3,
    })),
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: series.length > 1, position: 'top' as const, align: 'end' as const, labels: { color: theme.palette.text.secondary, boxWidth: 10 } },
      tooltip: {
        backgroundColor: theme.palette.background.paper,
        titleColor: theme.palette.text.primary,
        bodyColor: theme.palette.text.secondary,
        borderColor: theme.palette.divider,
        borderWidth: 1,
      },
    },
    scales: {
      x: { grid: { display: false }, ticks: { color: theme.palette.text.secondary, maxTicksLimit: 8 } },
      y: { beginAtZero: true, ticks: { color: theme.palette.text.secondary, precision: 0 }, grid: { color: theme.palette.divider } },
    },
  };

  // The canvas has no text of its own (WCAG 1.1.1): name it with each series' total.
  const summary = series.map((s) => `${s.label} ${s.data.reduce((sum, n) => sum + n, 0)}`).join(', ');

  return (
    <div role="img" aria-label={`${title}: ${summary}`} data-testid={testId} style={{ height: 260 }}>
      <Line data={data} options={options} />
    </div>
  );
}
