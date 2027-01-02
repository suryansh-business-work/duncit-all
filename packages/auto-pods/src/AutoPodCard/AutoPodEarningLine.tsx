import type { ReactNode } from 'react';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

/** "You could earn …" with the calculator beside it. */
export function AutoPodEarningLine({
  text,
  testId,
  action,
}: Readonly<{ text: string; testId: string; action?: ReactNode }>) {
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
      <Typography variant="body2" data-testid={testId} sx={{ color: 'success.main', fontWeight: 700 }}>
        {text}
      </Typography>
      {action}
    </Stack>
  );
}
