import type { ReactNode } from 'react';
import { Box, Stack } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { APP_SHELL_MAX_WIDTH } from '../app/appLayout';
import { AIRY } from './ui-standard';

/** A page's main actions, pinned above the bottom nav. The page keeps room for
 * it with its own bottom padding. */
export default function PinnedBottomBar({ children, testId }: Readonly<{ children: ReactNode; testId: string }>) {
  return (
    <Box
      data-testid={testId}
      sx={{
        position: 'fixed',
        left: 0,
        right: 0,
        bottom: 'var(--duncit-bottom-nav-height, 72px)',
        zIndex: (theme) => theme.zIndex.appBar + 1,
      }}
    >
      <Stack
        direction="row"
        spacing={1.5}
        sx={{
          maxWidth: APP_SHELL_MAX_WIDTH,
          mx: 'auto',
          boxSizing: 'border-box',
          py: 1.5,
          px: AIRY.gutter,
          bgcolor: 'background.paper',
          boxShadow: (theme) => `0 -4px 16px ${alpha(theme.palette.common.black, 0.06)}`,
        }}
      >
        {children}
      </Stack>
    </Box>
  );
}
