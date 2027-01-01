import type { ReactNode } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { AutoPodThumb } from './AutoPodThumb';

/** The offer's picture and title, with whatever lines sit under it. */
export function AutoPodHeading({
  image,
  title,
  children,
}: Readonly<{ image: string | null; title: string; children: ReactNode }>) {
  return (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'flex-start' }}>
      {image ? <AutoPodThumb url={image} /> : null}
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="subtitle1" title={title} sx={{ fontWeight: 700, lineHeight: 1.3 }}>
          {title}
        </Typography>
        {children}
      </Box>
    </Stack>
  );
}
