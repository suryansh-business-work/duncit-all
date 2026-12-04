import type { ReactNode } from 'react';
import { Box, Typography } from '@mui/material';

export interface Metric {
  label: string;
  value: ReactNode;
  hint?: string;
}

/**
 * Label / value pairs as a description list, so a screen reader reads each
 * number with its name. Used by the dashboard cards, the Vobiz credit and the
 * call drawer.
 */
export default function MetricList({ items }: Readonly<{ items: readonly Metric[] }>) {
  return (
    <Box
      component="dl"
      sx={{ m: 0, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' }, gap: 1.5 }}
    >
      {items.map((item) => (
        <Box key={item.label} sx={{ minWidth: 0 }}>
          <Typography component="dt" variant="caption" sx={{ color: 'text.secondary' }}>
            {item.label}
          </Typography>
          <Box component="dd" sx={{ m: 0 }}>
            <Typography component="div" variant="body1" sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>
              {item.value}
            </Typography>
            {item.hint ? (
              <Typography component="div" variant="caption" sx={{ color: 'text.secondary' }}>
                {item.hint}
              </Typography>
            ) : null}
          </Box>
        </Box>
      ))}
    </Box>
  );
}
