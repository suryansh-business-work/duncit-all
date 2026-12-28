import type { ReactNode } from 'react';
import { Stack, Typography } from '@mui/material';

interface FooterColumnProps {
  title: string;
  children: ReactNode;
}

/** One titled footer column. The heading gives the link group its name. */
export function FooterColumn({ title, children }: Readonly<FooterColumnProps>) {
  return (
    <Stack component="section" aria-label={title} sx={{ minWidth: 0 }}>
      <Typography component="h2" sx={{ fontWeight: 600, mb: '8px' }}>
        {title}
      </Typography>
      {children}
    </Stack>
  );
}
