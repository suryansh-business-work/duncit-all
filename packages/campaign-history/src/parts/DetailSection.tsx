import { useId, type ReactNode } from 'react';
import { Box, Typography } from '@mui/material';

/** A titled part of one campaign's details. */
export function DetailSection({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  const titleId = useId();
  return (
    <Box component="section" aria-labelledby={titleId}>
      <Typography id={titleId} component="h4" variant="overline" sx={{ color: 'text.secondary', display: 'block', mb: 0.5 }}>
        {title}
      </Typography>
      {children}
    </Box>
  );
}
