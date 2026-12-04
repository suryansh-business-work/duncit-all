import type { ReactNode } from 'react';
import { Stack, Typography } from '@mui/material';

/** One headed block of the call drawer. */
export default function DrawerSection({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <Stack component="section" spacing={1}>
      <Typography variant="subtitle2" component="h3" sx={{ fontWeight: 700 }}>
        {title}
      </Typography>
      {children}
    </Stack>
  );
}
