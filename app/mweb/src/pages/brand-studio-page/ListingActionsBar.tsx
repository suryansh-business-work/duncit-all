import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import PinnedBottomBar from '../../components/PinnedBottomBar';

/** The Add Product wizard's Back / Next, pinned under the step. Native twin: ListingForm's bar. */
export default function ListingActionsBar({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <PinnedBottomBar testId="listing-bar">
      <Box sx={{ width: '100%', '& button': { flex: 1 } }}>{children}</Box>
    </PinnedBottomBar>
  );
}
