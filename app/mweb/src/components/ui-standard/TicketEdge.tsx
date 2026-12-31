import { Box } from '@mui/material';

/** Half a circle of the page's ground bitten out of the ticket's side. */
const NOTCH_SX = {
  content: '""',
  position: 'absolute',
  top: 0,
  width: 16,
  height: 16,
  borderRadius: '50%',
  bgcolor: 'background.default',
} as const;

/**
 * Where a ticket tears: a dashed line across the card with a notch at each
 * side. Sits edge to edge inside a card that clips. Decoration only. Native
 * twin: TicketEdge.
 */
export default function TicketEdge() {
  return (
    <Box
      aria-hidden
      sx={{
        position: 'relative',
        height: 16,
        flex: '0 0 auto',
        display: 'flex',
        alignItems: 'center',
        px: 2,
        '&::before': { ...NOTCH_SX, left: -8 },
        '&::after': { ...NOTCH_SX, right: -8 },
      }}
    >
      <Box sx={{ flex: 1, borderTop: '2px dashed', borderColor: 'divider' }} />
    </Box>
  );
}
