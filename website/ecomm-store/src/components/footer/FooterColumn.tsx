import type { ReactNode } from 'react';
import { Stack, Typography } from '@mui/material';

interface FooterColumnProps {
  title: string;
  children: ReactNode;
  /** Runs the phone's full width instead of half of it. */
  wide?: boolean;
}

/** One titled footer column. The heading gives the link group its name. */
export function FooterColumn({ title, children, wide = false }: Readonly<FooterColumnProps>) {
  return (
    <Stack component="section" aria-label={title} sx={{ minWidth: 0, gridColumn: { xs: wide ? '1 / -1' : 'auto', md: 'auto' } }}>
      <Typography component="h2" sx={{ fontWeight: 600, mb: '8px' }}>
        {title}
      </Typography>
      {children}
    </Stack>
  );
}
