import type { ReactNode } from 'react';
import { Box, Card, CardContent, Typography } from '@mui/material';

/** A titled, outlined panel that fills its grid cell, so a TV row of panels lines up without scrolling. */
export default function Panel({ title, children, tv = false, id }: Readonly<{ title: string; children: ReactNode; tv?: boolean; id: string }>) {
  return (
    <Card variant="outlined" sx={{ height: '100%', minHeight: 0, display: 'flex', flexDirection: 'column' }} data-testid={`live-panel-${id}`}>
      <CardContent sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <Typography variant={tv ? 'h6' : 'subtitle1'} component="h2" sx={{ fontWeight: 700 }}>
          {title}
        </Typography>
        <Box sx={{ flex: 1, minHeight: 0, position: 'relative' }}>{children}</Box>
      </CardContent>
    </Card>
  );
}
