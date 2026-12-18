import type { ReactNode } from 'react';
import { Box, Typography } from '@mui/material';

export interface Fact {
  label: string;
  value: ReactNode;
}

/** Label and value pairs, read as pairs by a screen reader. */
export default function FactList({ facts }: Readonly<{ facts: readonly Fact[] }>) {
  return (
    <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: 'max-content minmax(0, 1fr)', columnGap: 2, rowGap: 0.75, m: 0 }}>
      {facts.map(({ label, value }) => (
        <Box key={label} sx={{ display: 'contents' }}>
          <Typography component="dt" variant="body2" sx={{ color: 'text.secondary' }}>
            {label}
          </Typography>
          <Typography component="dd" variant="body2" sx={{ m: 0, overflowWrap: 'anywhere' }}>
            {value}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}
