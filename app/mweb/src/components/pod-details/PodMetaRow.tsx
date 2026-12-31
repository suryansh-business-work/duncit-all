import type { ReactNode } from 'react';
import { Box, Stack } from '@mui/material';

interface Props {
  /** A `@mui/icons-material` glyph — sized and tinted by the row. */
  icon: ReactNode;
  children: ReactNode;
  /** Test id for the row root — the caller disambiguates repeated rows. */
  testId?: string;
}

/**
 * One fact about a pod — when, where, what kind — as an icon beside its
 * text. The icon names the fact, so the row needs no caption.
 * Native twin: components/details/PodMetaRow.
 */
export default function PodMetaRow({ icon, children, testId }: Readonly<Props>) {
  return (
    <Stack data-testid={testId} direction="row" spacing={2} sx={{ alignItems: 'flex-start' }}>
      <Box
        aria-hidden
        sx={{
          width: 48,
          height: 24,
          flexShrink: 0,
          color: 'accent.main',
          display: 'grid',
          placeItems: 'center',
          '& svg': { fontSize: 24 },
        }}
      >
        {icon}
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>{children}</Box>
    </Stack>
  );
}
