import { useMemo } from 'react';
import { Box } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { BarElement, CategoryScale, Chart as ChartJS, Legend, LinearScale, Tooltip } from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { formatDay, useTranslation } from '@duncit/app-settings';
import { SectionCard, chartSeriesColor } from '@duncit/ui';
import { dailyBarOptions } from '../../../lib/dailyBarOptions';
import type { DeliveryStatsData } from './queries';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

type Day = DeliveryStatsData['daily'][number];

/** One day's rows summed across providers, so the chart has one bar group per day. */
export function sumByDay(days: readonly Day[]) {
  const byDay = new Map<string, { accepted: number; delivered: number; read: number; failed: number }>();
  for (const day of days) {
    const sum = byDay.get(day.day) ?? { accepted: 0, delivered: 0, read: 0, failed: 0 };
    sum.accepted += day.accepted;
    sum.delivered += day.delivered;
    sum.read += day.read;
    sum.failed += day.failed + day.not_sent;
    byDay.set(day.day, sum);
  }
  return [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b));
}

/** Accepted beside delivered, read and failed, one group per day of the window. */
export default function DeliveryDailyChart({ days }: Readonly<{ days: readonly Day[] }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const data = useMemo(() => {
    const rows = sumByDay(days);
    const series = [
      ['accepted', t('waDelivery.stats.accepted')],
      ['delivered', t('waDelivery.stats.delivered')],
      ['read', t('waDelivery.stats.read')],
      ['failed', t('waDelivery.stats.failed')],
    ] as const;
    return {
      labels: rows.map(([day]) => formatDay(day)),
      datasets: series.map(([field, label], index) => ({
        label,
        data: rows.map(([, sum]) => sum[field]),
        backgroundColor: chartSeriesColor(theme, index),
        borderRadius: 2,
      })),
    };
  }, [days, t, theme]);

  const options = useMemo(() => dailyBarOptions(theme, false), [theme]);

  return (
    <SectionCard title={t('waDelivery.stats.daily')}>
      <Box sx={{ height: 260, position: 'relative' }} data-testid="delivery-daily-chart">
        <Bar data={data} options={options} aria-label={t('waDelivery.stats.daily')} role="img" />
      </Box>
    </SectionCard>
  );
}
