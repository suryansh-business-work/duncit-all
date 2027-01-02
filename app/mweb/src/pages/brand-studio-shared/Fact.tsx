import type { ReactNode } from 'react';
import { Stack, Typography } from '@mui/material';
import { spacing } from '@duncit/auth-tokens';

interface Props {
  label: string;
  value: ReactNode;
  /** Label at the start, value at the end of the line, as in a card of facts. */
  split?: boolean;
}

/** One fact of a desk row: `label: value`, or label and value apart. Native twin: brand-orders/Fact. */
export default function Fact({ label, value, split = false }: Readonly<Props>) {
  if (split) {
    return (
      <Stack direction="row" sx={{ justifyContent: 'space-between', gap: `${spacing.md}px` }}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>{label}</Typography>
        <Typography variant="body2" sx={{ color: 'text.primary', fontWeight: 700, textAlign: 'right', minWidth: 0, overflowWrap: 'anywhere' }}>{value}</Typography>
      </Stack>
    );
  }
  return (
    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
      {label}: <Typography component="span" variant="body2" sx={{ color: 'text.primary' }}>{value}</Typography>
    </Typography>
  );
}
