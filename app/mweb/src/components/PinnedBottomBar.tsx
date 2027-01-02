import type { ReactNode } from 'react';
import { Box, Stack } from '@mui/material';
import { dock, spacing } from '@duncit/auth-tokens';
import { FLOATING_BAR_BOTTOM, floatingSurfaceSx } from '@duncit/ui/floating-bar';
import { APP_SHELL_MAX_WIDTH } from '../app/appLayout';

/** The bottom padding a page keeps so its last line clears the bar, the phone's
 * home indicator included. */
export const PINNED_BAR_ROOM = `calc(${dock.height + dock.gap * 2}px + env(safe-area-inset-bottom, 0px))`;

/** A page's main actions, floating above the bottom nav on the menu's own
 * surface. The page keeps room for it with its own bottom padding. */
export default function PinnedBottomBar({ children, testId }: Readonly<{ children: ReactNode; testId: string }>) {
  return (
    <Box
      data-testid={testId}
      sx={{
        position: 'fixed',
        left: 0,
        right: 0,
        bottom: FLOATING_BAR_BOTTOM,
        zIndex: (theme) => theme.zIndex.appBar + 1,
        px: `${dock.inset}px`,
        // The gap round the bar belongs to the page under it.
        pointerEvents: 'none',
      }}
    >
      <Stack
        direction="row"
        spacing={1.5}
        sx={[
          floatingSurfaceSx,
          { maxWidth: APP_SHELL_MAX_WIDTH, mx: 'auto', boxSizing: 'border-box', p: `${spacing.md}px`, pointerEvents: 'auto' },
        ]}
      >
        {children}
      </Stack>
    </Box>
  );
}
