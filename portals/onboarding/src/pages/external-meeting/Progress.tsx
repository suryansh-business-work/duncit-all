import { Box, LinearProgress, Stack, Typography } from '@mui/material';
import { fill, progressPosition } from '@duncit/earn-meeting';
import type { ProgressProps } from '@duncit/earn-meeting/react';

/** Where the visitor is: "Step 2 of 4" and the step's name in words, and a filling bar for everyone. */
export function Progress({ steps, current, copy }: Readonly<ProgressProps>) {
  const { position, total, label } = progressPosition(steps, current, copy);
  return (
    <Box>
      <Stack direction="row" spacing={1} aria-live="polite" sx={{ alignItems: 'baseline', flexWrap: 'wrap' }}>
        <Typography variant="overline" sx={{ color: 'primary.main', fontWeight: 800 }}>
          {fill(copy.progress, { current: position, total })}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {label}
        </Typography>
      </Stack>
      <Stack direction="row" spacing={1} aria-hidden sx={{ mt: 1 }}>
        {steps.map((step, index) => (
          <LinearProgress key={step} variant="determinate" value={index <= current ? 100 : 0} sx={{ flex: 1, borderRadius: 1 }} />
        ))}
      </Stack>
    </Box>
  );
}
