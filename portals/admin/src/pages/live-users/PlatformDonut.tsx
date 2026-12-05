import { useMemo } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { ArcElement, Chart as ChartJS, Tooltip, type ChartData, type ChartOptions } from 'chart.js';
import { Doughnut } from 'react-chartjs-2';
import { useTranslation } from '@duncit/shell';
import { chartTooltip } from '@duncit/ui';
import type { LiveUsersPlatformRow } from './documents';
import { count } from './format';
import { PLATFORM_LABEL, platformColor } from './labels';

ChartJS.register(ArcElement, Tooltip);

/** Every registered member once, by the platform they signed up on; the legend carries the numbers so colour is never the only cue. */
export default function PlatformDonut({ platforms }: Readonly<{ platforms: readonly LiveUsersPlatformRow[] }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const rows = platforms.filter((row) => row.total > 0);
  const total = rows.reduce((sum, row) => sum + row.total, 0);

  const data = useMemo<ChartData<'doughnut'>>(
    () => ({
      labels: rows.map((row) => t(PLATFORM_LABEL[row.platform])),
      datasets: [
        {
          data: rows.map((row) => row.total),
          backgroundColor: rows.map((row) => platformColor(theme, row.platform)),
          borderColor: theme.palette.background.paper,
          borderWidth: 2,
        },
      ],
    }),
    [rows, theme, t]
  );
  const options = useMemo<ChartOptions<'doughnut'>>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      cutout: '68%',
      plugins: { legend: { display: false }, tooltip: { ...chartTooltip(theme), callbacks: { label: (item) => `${item.label}: ${count(item.parsed)}` } } },
    }),
    [theme]
  );

  if (total === 0) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="live-donut-empty">
        {t('admin.liveUsers.donut.empty')}
      </Typography>
    );
  }
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: 'center', height: '100%' }} data-testid="live-donut">
      <Box sx={{ position: 'relative', width: '100%', maxWidth: (theme) => theme.spacing(28), aspectRatio: '1', flexShrink: 0 }}>
        <Doughnut data={data} options={options} aria-label={t('admin.liveUsers.donut.title')} role="img" />
      </Box>
      <Stack component="ul" spacing={1} sx={{ listStyle: 'none', p: 0, m: 0, minWidth: 0, flex: 1 }}>
        {rows.map((row) => (
          <Stack component="li" key={row.platform} direction="row" spacing={1} sx={{ alignItems: 'center' }} data-testid={`live-donut-${row.platform.toLowerCase()}`}>
            <Box sx={{ width: (theme) => theme.spacing(1.25), height: (theme) => theme.spacing(1.25), borderRadius: '50%', bgcolor: platformColor(theme, row.platform), flexShrink: 0 }} />
            <Typography variant="body2" sx={{ flex: 1 }} noWrap>
              {t(PLATFORM_LABEL[row.platform])}
            </Typography>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>
              {count(row.total)}
            </Typography>
            <Typography variant="caption" sx={{ color: 'text.secondary', minWidth: (theme) => theme.spacing(5), textAlign: 'right' }}>
              {Math.round((row.total / total) * 100)}%
            </Typography>
          </Stack>
        ))}
      </Stack>
    </Stack>
  );
}
