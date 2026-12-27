import type { ReactNode } from 'react';
import { Box, Link, Typography } from '@mui/material';

export interface Detail {
  label: string;
  value: string;
  href?: string;
}

/** Label and value pairs. A detail nobody has filled in is left out, never guessed. */
export function DetailList({ details, empty }: Readonly<{ details: Detail[]; empty: ReactNode }>) {
  const filled = details.filter((detail) => detail.value.trim() !== '');
  if (filled.length === 0) return <Typography color="text.secondary">{empty}</Typography>;
  return (
    <Box component="dl" sx={{ m: 0, display: 'grid', columnGap: 3, rowGap: 1, gridTemplateColumns: { xs: '1fr', sm: 'max-content 1fr' } }}>
      {filled.map((detail) => (
        <Box key={detail.label} sx={{ display: 'contents' }}>
          <Typography component="dt" color="text.secondary">
            {detail.label}
          </Typography>
          <Typography component="dd" sx={{ m: 0, fontWeight: 700, whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>
            {detail.href ? <Link href={detail.href}>{detail.value}</Link> : detail.value}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}
