import { useMemo } from 'react';
import { Box, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { BarElement, CategoryScale, Chart as ChartJS, Legend, LineElement, LinearScale, PointElement, Tooltip as ChartTooltip, type ChartData } from 'chart.js';
import { Chart } from 'react-chartjs-2';
import { formatDay } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import type { LeadsDashboard } from '../../api/leadsDashboard.gql';
import { typeColour } from './dashboardInput';

ChartJS.register(BarElement, LineElement, PointElement, CategoryScale, LinearScale, ChartTooltip, Legend);

interface Props {
  trend: LeadsDashboard['trend'];
  bucket: LeadsDashboard['trend_bucket'];
}

/** Leads added per period, a stacked bar per lead type, with a line for those of them on the Won stage now. */
export default function TrendChart({ trend, bucket }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const title = t('crmLeadsDash.section.trend');
  const types = useMemo(() => trend[0]?.by_type.map((row) => row.entity_type) ?? [], [trend]);
  const data = useMemo<ChartData<'bar' | 'line'>>(
    () => ({
      labels: trend.map((point) => formatDay(point.period)),
      datasets: [
        ...types.map((type, index) => ({
          type: 'bar' as const,
          label: t(`crmLeadsDash.type.${type}`),
          data: trend.map((point) => point.by_type[index].count),
          backgroundColor: typeColour(theme, type),
          stack: 'leads',
          borderRadius: 4,
          maxBarThickness: 28,
        })),
        {
          type: 'line' as const,
          label: t('crmLeadsDash.series.won'),
          data: trend.map((point) => point.won),
          borderColor: theme.palette.success.dark,
          backgroundColor: theme.palette.success.dark,
          pointRadius: 2,
          tension: 0.3,
        },
      ],
    }),
    [trend, types, t, theme]
  );
  const options = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index' as const, intersect: false },
      scales: {
        x: { stacked: true, ticks: { color: theme.palette.text.secondary }, grid: { display: false } },
        y: { stacked: true, beginAtZero: true, ticks: { precision: 0, color: theme.palette.text.secondary } },
      },
      plugins: { legend: { position: 'bottom' as const, labels: { boxWidth: 12, color: theme.palette.text.secondary } } },
    }),
    [theme.palette.text.secondary]
  );
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 240 }}>
      <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="dash-trend-bucket">
        {t(`crmLeadsDash.bucket.${bucket}`)}
      </Typography>
      <Box sx={{ flex: 1, minHeight: 0 }}>
        <Chart type="bar" data={data} options={options} role="img" aria-label={t('crmLeadsDash.chartAria', { vars: { title, count: trend.length } })} />
      </Box>
    </Box>
  );
}
