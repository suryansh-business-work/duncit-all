import type { ReactNode } from 'react';
import { Card, CardContent, Stack, Typography } from '@mui/material';

interface Props {
  title: string;
  testId: string;
  children: ReactNode;
}

/** One card of the Reviews & ratings page: its heading over what it holds. */
export default function Panel({ title, testId, children }: Readonly<Props>) {
  return (
    <Card variant="outlined" data-testid={testId}>
      <CardContent>
        <Stack spacing={1.5}>
          <Typography variant="h6" component="h3">
            {title}
          </Typography>
          {children}
        </Stack>
      </CardContent>
    </Card>
  );
}
