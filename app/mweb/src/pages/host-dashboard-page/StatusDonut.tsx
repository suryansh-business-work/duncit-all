import { Box, Stack, Typography } from '@mui/material';
import { PieChart } from '@mui/x-charts/PieChart';
import { statusShares, type StatusSlice } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { shareTooltip } from './chart-format';

const DONUT_SIZE = 180;
const INNER_RADIUS = 58;
const DOT_SIZE = 10;

/** Pod-status donut with the total in the middle and a legend that gives each
 * state its count and share. RN twin: app's `InsightsDonut`. */
export default function StatusDonut({ slices }: Readonly<{ slices: readonly StatusSlice[] }>) {
  const { t } = useTranslation();
  const { total, shares } = statusShares(slices);
  const legendValue = (count: number, percent: number) =>
    t('mweb.hostDashboard.insights.legendValue', { vars: { count, percent } });
  return (
    <Stack
      data-testid="insights-status-donut"
      direction={{ xs: 'column', sm: 'row' }}
      spacing={2}
      sx={{ alignItems: 'center' }}
    >
      <Box sx={{ position: 'relative', width: DONUT_SIZE, height: DONUT_SIZE, flexShrink: 0 }}>
        <PieChart
          width={DONUT_SIZE}
          height={DONUT_SIZE}
          hideLegend
          margin={{ top: 0, right: 0, bottom: 0, left: 0 }}
          series={[
            {
              innerRadius: INNER_RADIUS,
              paddingAngle: 1,
              cornerRadius: 3,
              valueFormatter: shareTooltip(shares, legendValue),
              data: shares.map((s, i) => ({ id: i, value: s.value, label: s.label, color: s.color })),
            },
          ]}
        />
        <Stack
          sx={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}
        >
          <Typography data-testid="insights-donut-total" sx={{ fontSize: '1.5rem', fontWeight: 700, lineHeight: 1.1 }}>
            {total}
          </Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('mweb.hostDashboard.insights.donutTotal')}
          </Typography>
        </Stack>
      </Box>
      <Stack component="ul" spacing={1} sx={{ flex: 1, width: '100%', m: 0, p: 0, listStyle: 'none' }}>
        {shares.map((s) => (
          <Stack
            component="li"
            key={s.label}
            data-testid="insights-legend-row"
            direction="row"
            spacing={1}
            sx={{ alignItems: 'center' }}
          >
            <Box sx={{ width: DOT_SIZE, height: DOT_SIZE, borderRadius: '50%', bgcolor: s.color, flexShrink: 0 }} />
            <Typography variant="body2" sx={{ flex: 1, minWidth: 0 }}>
              {s.label}
            </Typography>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {legendValue(s.value, s.percent)}
            </Typography>
          </Stack>
        ))}
      </Stack>
    </Stack>
  );
}
