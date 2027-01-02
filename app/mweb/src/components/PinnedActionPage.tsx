import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import { PinnedActionProvider } from '@duncit/ui/pinned-action';
import PinnedBottomBar, { PINNED_BAR_ROOM } from './PinnedBottomBar';

/** A page whose main action stays above the bottom nav: shared and local forms
 * put it on PinnedBottomBar, and the page keeps room for the bar. */
export default function PinnedActionPage({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <PinnedActionProvider bar={PinnedBottomBar}>
      <Box sx={{ pb: PINNED_BAR_ROOM }}>{children}</Box>
    </PinnedActionProvider>
  );
}
