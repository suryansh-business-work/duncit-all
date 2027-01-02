import type { ReactNode } from 'react';
import { Box } from '@mui/material';

/** A studio row's glyph on its soft round ground. Native twin: studio/components/IconDisc. */
export default function IconDisc({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <Box
      aria-hidden
      sx={{
        width: 40,
        height: 40,
        flex: '0 0 auto',
        borderRadius: '50%',
        display: 'grid',
        placeItems: 'center',
        bgcolor: 'action.hover',
        color: 'accent.main',
        '& svg': { fontSize: 20 },
      }}
    >
      {children}
    </Box>
  );
}
