import type { ReactNode } from 'react';
import { Card, Stack } from '@mui/material';
import { spacing } from '@duncit/auth-tokens';

/** A hairline above every row but the first. Drawn by the rows themselves, so a
 * row that renders nothing leaves no stray line behind. */
export const ROW_LINES_SX = {
  '& > :not(:first-child)': { borderTop: '1px solid', borderTopColor: 'divider' },
} as const;

/** A card of compact checkout rows, split by hairlines. */
export default function RowCard({ children, testId }: Readonly<{ children: ReactNode; testId?: string }>) {
  return (
    <Card data-testid={testId}>
      <Stack sx={{ px: `${spacing.card}px`, ...ROW_LINES_SX }}>
        {children}
      </Stack>
    </Card>
  );
}
