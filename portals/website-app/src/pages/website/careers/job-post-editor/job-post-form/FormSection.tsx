import type { ReactNode } from 'react';
import { Paper, Stack, Typography } from '@mui/material';

interface Props {
  id: string;
  title: string;
  children: ReactNode;
}

/** One titled block of the editor, announced as its own region. */
export default function FormSection({ id, title, children }: Readonly<Props>) {
  return (
    <Paper variant="outlined" component="section" aria-labelledby={id} sx={{ p: { xs: 2, sm: 3 } }}>
      <Typography id={id} variant="subtitle1" component="h2" sx={{ fontWeight: 700, mb: 2 }}>
        {title}
      </Typography>
      <Stack spacing={1}>{children}</Stack>
    </Paper>
  );
}
