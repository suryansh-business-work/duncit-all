import { Box, Stack, Typography } from '@mui/material';
import { STUDIO_BAR_PATTERN, studioBarHeight, type StudioTrendBar } from '@duncit/utils';
import { useDateFormat } from '../../utils/dateFormat';

interface Props {
  bars: readonly StudioTrendBar[];
  /** The figure over a bar, short (₹1.2k, 12). */
  format: (value: number) => string;
  testId: string;
  height?: number;
}

const labelSx = { fontSize: 10, lineHeight: '16px' } as const;

/**
 * A period's figure, one bar per week or month, with its figure over it (zero
 * included, drawn as a thin line) and its week or month under it. One image to a screen reader, named by the whole
 * series. Native twin: dashboard/earnings/TrendBars.
 */
export default function TrendBars({ bars, format, testId, height = 150 }: Readonly<Props>) {
  const { formatPattern } = useDateFormat();
  const max = Math.max(...bars.map((bar) => bar.value), 0);
  const named = bars.map((bar) => ({ ...bar, name: formatPattern(bar.start, STUDIO_BAR_PATTERN[bar.unit]), figure: format(bar.value) }));
  return (
    <Stack
      data-testid={`${testId}-bars`}
      role="img"
      aria-label={named.map((bar) => `${bar.name} ${bar.figure}`).join(', ')}
      direction="row"
      spacing={1}
      sx={{ height }}
    >
      {named.map((bar) => (
        <Stack key={bar.start} spacing={0.5} sx={{ flex: 1, minWidth: 0, alignItems: 'center' }}>
          <Typography noWrap sx={{ ...labelSx, minHeight: 16, fontWeight: 700 }}>
            {bar.figure}
          </Typography>
          <Box sx={{ flex: 1, width: '100%', maxWidth: 32, borderRadius: 0.5, overflow: 'hidden', display: 'flex', alignItems: 'flex-end' }}>
            <Box data-testid={`${testId}-bar-${bar.start}`} style={{ height: `${studioBarHeight(bar.value, max)}%` }} sx={{ width: '100%', minHeight: '4px', borderRadius: 0.5, bgcolor: 'primary.main' }} />
          </Box>
          <Typography noWrap sx={{ ...labelSx, fontWeight: 600, color: 'text.secondary' }}>
            {bar.name}
          </Typography>
        </Stack>
      ))}
    </Stack>
  );
}
