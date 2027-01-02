import type { ReactNode } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import { spacing } from '@duncit/auth-tokens';

interface Props {
  icon: ReactNode;
  title: string;
  subtitle: string;
  chip: ReactNode;
}

/** One provider a brand needs to go live: what it is, which account, and its standing. Native twin: brand-list/ProviderRow. */
export default function ProviderRow({ icon, title, subtitle, chip }: Readonly<Props>) {
  return (
    <Stack direction="row" sx={{ alignItems: 'center', gap: `${spacing.md}px`, py: `${spacing.sm}px`, borderTop: 1, borderColor: 'divider' }}>
      <Box aria-hidden sx={{ display: 'flex', color: 'primary.main' }}>{icon}</Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography sx={{ fontSize: 15, fontWeight: 700 }}>{title}</Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary', overflowWrap: 'anywhere' }}>{subtitle}</Typography>
      </Box>
      {chip}
    </Stack>
  );
}
