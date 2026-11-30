import type { ReactNode } from 'react';
import { Box, Grid } from '@mui/material';

interface Props {
  /** What is written. */
  children: ReactNode;
  preview: ReactNode;
}

/** What it says on one side, and how it looks on the other, staying in sight as the page moves. */
export default function WriteAndLook({ children, preview }: Readonly<Props>) {
  return (
    <Grid container spacing={2}>
      <Grid size={{ xs: 12, lg: 7 }}>{children}</Grid>
      <Grid size={{ xs: 12, lg: 5 }}>
        <Box sx={{ position: { lg: 'sticky' }, top: (theme) => theme.spacing(2) }}>{preview}</Box>
      </Grid>
    </Grid>
  );
}
