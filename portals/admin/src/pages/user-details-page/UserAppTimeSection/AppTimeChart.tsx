import { useMemo, useState } from 'react';
import { Box, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { BarElement, CategoryScale, Chart as ChartJS, LinearScale, Tooltip, type ChartData, type ChartOptions } from 'chart.js';
import { Bar } from 'react-chartjs-2';
import type { UserAppTime } from '@duncit/gql-types';
import { formatDay, formatElapsedMs } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { categoryAxis, chartSeriesColor, chartTooltip, valueAxis } from '@duncit/ui';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip);

export type AppTimeView = 'daily' | 'monthly';

interface Bars {
  labels: string[];
  values: number[];
  sessions: number[];
}

/** The bars of one view: the last 30 days, or the last 12 months, in the admin's date format. */
export function barsOf(time: Pick<UserAppTime, 'daily' | 'monthly'>, view: AppTimeView): Bars {
  if (view === 'daily') {
    return {
      labels: time.daily.map((day) => formatDay(day.date)),
      values: time.daily.map((day) => day.time_ms),
      sessions: time.daily.map((day) => day.sessions),
    };
  }
  return {
    labels: time.monthly.map((month) => formatDay(month.month)),
    values: time.monthly.map((month) => month.time_ms),
    sessions: time.monthly.map((month) => month.sessions),
  };
}

/** Daily or monthly time in the app as bars; each bar's tooltip says the time and the sessions behind it. */
export default function AppTimeChart({ time }: Readonly<{ time: UserAppTime }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [view, setView] = useState<AppTimeView>('daily');
  const bars = useMemo(() => barsOf(time, view), [time, view]);
  const label = view === 'daily' ? t('admin.timeInApp.dailyChart') : t('admin.timeInApp.monthlyChart');

  const data = useMemo<ChartData<'bar'>>(
    () => ({
      labels: bars.labels,
      datasets: [{ label, data: bars.values, backgroundColor: chartSeriesColor(theme, 0), borderRadius: 2, maxBarThickness: 28 }],
    }),
    [bars, label, theme]
  );
  const options = useMemo<ChartOptions<'bar'>>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          ...chartTooltip(theme),
          callbacks: {
            label: (item) =>
              t('admin.timeInApp.barTooltip', {
                vars: { time: formatElapsedMs(item.parsed.y), sessions: bars.sessions[item.dataIndex] ?? 0 },
              }),
          },
        },
      },
      scales: { x: categoryAxis(theme, view === 'daily' ? 10 : 12), y: valueAxis(theme, formatElapsedMs) },
    }),
    [theme, t, bars, view]
  );

  return (
    <Stack spacing={1}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography variant="subtitle2" component="h3">
          {label}
        </Typography>
        <ToggleButtonGroup
          size="small"
          exclusive
          value={view}
          onChange={(_event, next: AppTimeView | null) => next && setView(next)}
          aria-label={t('admin.timeInApp.viewLabel')}
        >
          <ToggleButton value="daily" data-testid="admin-user-app-time-view-daily">
            {t('admin.timeInApp.daily')}
          </ToggleButton>
          <ToggleButton value="monthly" data-testid="admin-user-app-time-view-monthly">
            {t('admin.timeInApp.monthly')}
          </ToggleButton>
        </ToggleButtonGroup>
      </Stack>
      <Box sx={{ height: 220, position: 'relative' }}>
        <Bar data={data} options={options} role="img" aria-label={label} />
      </Box>
    </Stack>
  );
}
