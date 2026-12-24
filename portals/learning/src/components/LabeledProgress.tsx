import { Box, LinearProgress, Stack, Typography } from '@mui/material';
import { formatPercent } from '../lib/format';

export interface LabeledProgressProps {
  /** 0 to 100. */
  value: number;
  /** The progress bar's name for screen readers, e.g. "CRM: 4 of 10 videos". */
  label: string;
  /** The line shown beside the bar; the percentage when left out. */
  text?: string;
  color?: 'primary' | 'success';
}

/** A thin bar with its figure beside it: the one progress look on every Learning screen. */
export default function LabeledProgress({ value, label, text, color = 'primary' }: Readonly<LabeledProgressProps>) {
  const clamped = Math.min(100, Math.max(0, value));
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <LinearProgress variant="determinate" value={clamped} color={color} aria-label={label} sx={{ height: (theme) => theme.spacing(0.75), borderRadius: 1 }} />
      </Box>
      <Typography variant="caption" sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>
        {text ?? formatPercent(clamped)}
      </Typography>
    </Stack>
  );
}
