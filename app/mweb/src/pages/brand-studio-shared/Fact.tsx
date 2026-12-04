import type { ReactNode } from 'react';
import { Typography } from '@mui/material';

/** One `label: value` line of a desk row. Native twin: brand-orders/Fact. */
export default function Fact({ label, value }: Readonly<{ label: string; value: ReactNode }>) {
  return (
    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
      {label}: <Typography component="span" variant="body2" sx={{ color: 'text.primary' }}>{value}</Typography>
    </Typography>
  );
}
