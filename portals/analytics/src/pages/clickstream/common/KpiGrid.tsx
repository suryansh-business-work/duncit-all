import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import { StatCard } from '@duncit/ui';

export interface Kpi {
  id: string;
  label: string;
  value: ReactNode;
  hint?: string;
}

/** Headline numbers as a responsive grid of tiles. */
export default function KpiGrid({ tiles, testId }: Readonly<{ tiles: readonly Kpi[]; testId: string }>) {
  return (
    <Box
      data-testid={testId}
      sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' } }}
    >
      {tiles.map((tile) => (
        <Box key={tile.id} data-testid={`${testId}-${tile.id}`}>
          <StatCard label={tile.label} value={tile.value} hint={tile.hint} cardVariant="outlined" />
        </Box>
      ))}
    </Box>
  );
}
