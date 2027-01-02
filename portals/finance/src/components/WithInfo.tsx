import type { ReactNode } from 'react';
import { Box, Stack } from '@mui/material';
import { HelpTip } from '@duncit/ui';

/** A form field with its info button beside it. */
export default function WithInfo({ info, label, children }: Readonly<{ info: string; label: string; children: ReactNode }>) {
  return (
    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'flex-start' }}>
      <Box sx={{ flex: 1 }}>{children}</Box>
      <Box sx={{ pt: 1 }}>
        <HelpTip title={info} label={label} />
      </Box>
    </Stack>
  );
}
