import type { ReactNode } from 'react';
import { Box } from '@mui/material';

/** The round tile an ordering reason's icon sits on. */
export default function OrderingIconDisc({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <Box
      aria-hidden
      sx={{
        width: 44,
        height: 44,
        flexShrink: 0,
        borderRadius: '50%',
        bgcolor: 'action.hover',
        color: 'accent.main',
        display: 'grid',
        placeItems: 'center',
      }}
    >
      {children}
    </Box>
  );
}
