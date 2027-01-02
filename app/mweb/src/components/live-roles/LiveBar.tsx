import { Box } from '@mui/material';
import { radii } from '@duncit/auth-tokens';
import { SOFT } from './liveStyles';

const HEIGHT = 9;

/** How many of the booked guests have arrived, as a filled line. The words beside it say the count. */
export default function LiveBar({ value, total }: Readonly<{ value: number; total: number }>) {
  const share = total > 0 ? Math.min(value / total, 1) : 0;
  return (
    <Box
      aria-hidden
      data-testid="live-progress"
      sx={{ height: HEIGHT, flexShrink: 0, borderRadius: `${radii.pill}px`, overflow: 'hidden', bgcolor: SOFT }}
    >
      <Box
        data-testid="live-progress-fill"
        sx={{ height: HEIGHT, width: `${Math.round(share * 100)}%`, bgcolor: 'primary.main' }}
      />
    </Box>
  );
}
