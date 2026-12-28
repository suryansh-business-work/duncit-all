import { useId, type ReactNode } from 'react';
import { Paper, Stack, Typography } from '@mui/material';

interface LegalSectionProps {
  title: string;
  body?: string;
  testId: string;
  children: ReactNode;
}

/** One titled card on the store's legal pages. */
export function LegalSection({ title, body, testId, children }: Readonly<LegalSectionProps>) {
  const titleId = useId();
  return (
    <Paper component="section" aria-labelledby={titleId} sx={{ p: { xs: 2, md: 3 } }} data-testid={testId}>
      <Stack spacing={2}>
        <Stack spacing={0.5}>
          <Typography id={titleId} variant="h3" component="h2">
            {title}
          </Typography>
          {body ? <Typography color="text.secondary">{body}</Typography> : null}
        </Stack>
        {children}
      </Stack>
    </Paper>
  );
}
