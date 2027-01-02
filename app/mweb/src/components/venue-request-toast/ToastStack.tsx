import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import { dock, motion, spacing } from '@duncit/auth-tokens';
import { FLOATING_BAR_BASE } from '@duncit/ui/floating-bar';

import { APP_SHELL_MAX_WIDTH } from '../../app/appLayout';
import { REDUCED_MOTION, transformEase } from '../../theme/motion';

/** Where the waiting cards stand: just above the menu, one over the other. */
export default function ToastStack({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <Box
      sx={(theme) => ({
        position: 'fixed',
        left: 0,
        right: 0,
        bottom: FLOATING_BAR_BASE,
        zIndex: theme.zIndex.appBar + 2,
        display: 'flex',
        flexDirection: 'column',
        gap: `${spacing.sm}px`,
        mx: 'auto',
        maxWidth: APP_SHELL_MAX_WIDTH,
        px: `${dock.inset}px`,
        pointerEvents: 'none',
        // Goes down with the menu while a scroll has put it away.
        transform: 'translateY(var(--duncit-bottom-nav-shift, 0px))',
        transition: transformEase(motion.base),
        [REDUCED_MOTION]: { transition: 'none' },
      })}
    >
      {children}
    </Box>
  );
}
