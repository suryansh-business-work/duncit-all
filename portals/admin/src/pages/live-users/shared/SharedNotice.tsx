import type { ReactNode } from 'react';
import { Card, CardContent, Stack, Typography } from '@mui/material';

/** A centred card for a link that cannot show the board yet (or any more): why, and what to do. */
export default function SharedNotice({ title, body, children, id }: Readonly<{ title: string; body?: string; children?: ReactNode; id: string }>) {
  return (
    <Stack sx={{ minHeight: '100dvh', alignItems: 'center', justifyContent: 'center', p: 2 }} data-testid={`live-shared-${id}`}>
      <Card variant="outlined" sx={{ width: '100%', maxWidth: (theme) => theme.spacing(60) }}>
        <CardContent>
          <Stack spacing={2}>
            <Typography variant="h5" component="h1">
              {title}
            </Typography>
            {body && (
              <Typography variant="body1" sx={{ color: 'text.secondary' }}>
                {body}
              </Typography>
            )}
            {children}
          </Stack>
        </CardContent>
      </Card>
    </Stack>
  );
}
