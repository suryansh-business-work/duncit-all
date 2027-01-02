import type { ReactNode } from 'react';
import { Card, Stack, Typography } from '@mui/material';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

interface Props {
  title?: string;
  children: ReactNode;
  testId?: string;
}

/** A titled card of settings rows. Native twin: components/account/SettingsGroup. */
export default function SettingsGroup({ title, children, testId }: Readonly<Props>) {
  return (
    <Stack spacing={1} sx={title ? { pt: 1 } : undefined}>
      {title ? (
        <Typography component="h2" sx={{ fontSize: 13, fontWeight: 700, color: 'text.secondary', px: 2 }}>
          {title}
        </Typography>
      ) : null}
      <Card data-testid={testId} sx={{ py: 0.5, ...RISE_CHILDREN_SX }}>
        {children}
      </Card>
    </Stack>
  );
}
