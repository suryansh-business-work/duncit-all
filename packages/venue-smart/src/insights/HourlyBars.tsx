import { useId } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import { useFloorCopy } from '../common/copy';

interface Props {
  bars: readonly { hour: number; value: number }[];
}

/**
 * People coming in by hour of the day, as bars a screen reader reads as a
 * list ("14:00, 12 came in"). Heights are shares of the busiest hour.
 */
export default function HourlyBars({ bars }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const headingId = useId();
  const most = Math.max(...bars.map((bar) => bar.value));
  return (
    <Stack spacing={0.5}>
      <Typography variant="body2" sx={{ color: 'text.secondary' }} id={headingId}>
        {t('venueSmartCameras.insights.footfall.byHour')}
      </Typography>
      <Box role="list" aria-labelledby={headingId} sx={{ display: 'flex', alignItems: 'flex-end', gap: 0.5, height: 160 }} data-testid="footfall-chart">
        {bars.map((bar) => (
          <Stack
            key={bar.hour}
            role="listitem"
            aria-label={t('venueSmartWebFloor.insights.hourBar', { vars: { hour: bar.hour, count: bar.value } })}
            sx={{ flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center' }}
            data-testid={`footfall-bar-${bar.hour}`}
          >
            <Box sx={{ width: '100%', height: `${(bar.value / most) * 100}%`, minHeight: 2, bgcolor: 'primary.main', borderRadius: 1 }} />
            <Typography variant="caption" aria-hidden sx={{ color: 'text.secondary' }}>
              {bar.hour}
            </Typography>
          </Stack>
        ))}
      </Box>
    </Stack>
  );
}
