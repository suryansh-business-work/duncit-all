import { Box, CircularProgress, Typography } from '@mui/material';
import { formatPercent } from '../../lib/format';

/** How far along the person is overall: a ring with the percentage in the middle. */
export default function CompletionRing({ percent, label }: Readonly<{ percent: number; label: string }>) {
  const value = Math.min(100, Math.max(0, percent));
  return (
    <Box sx={{ position: 'relative', display: 'inline-flex', width: (theme) => theme.spacing(18), height: (theme) => theme.spacing(18) }}>
      <CircularProgress variant="determinate" value={100} size="100%" thickness={4} sx={{ color: 'action.hover', position: 'absolute' }} aria-hidden />
      <CircularProgress variant="determinate" value={value} size="100%" thickness={4} color="primary" aria-label={label} sx={{ position: 'absolute' }} />
      <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
        <Typography variant="h5" component="span" sx={{ fontWeight: 800 }}>
          {formatPercent(value)}
        </Typography>
      </Box>
    </Box>
  );
}
