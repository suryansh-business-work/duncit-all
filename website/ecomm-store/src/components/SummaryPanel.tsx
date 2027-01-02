import type { ReactNode } from 'react';
import { Box, Stack, Typography } from '@mui/material';

import { STORE_TOKENS as T } from '../theme/tokens';

/** The two columns of a page that ends in money: the work on the left, the summary beside it. */
export const WITH_SUMMARY_SX = {
  display: 'grid',
  alignItems: 'start',
  gap: { xs: '16px', md: '32px' },
  gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) 400px' },
} as const;

/** The edged cream card the cart and checkout are built from. */
export const CARD_SX = { bgcolor: T.surface, border: 1, borderColor: T.border, borderRadius: `${T.radius.card}px` } as const;

interface SummaryPanelProps {
  title: string;
  /** A card of its own over the money, e.g. what is being bought. */
  above?: ReactNode;
  children: ReactNode;
}

/** The card an order's money sits in: cart, checkout and the placed order. */
export function SummaryPanel({ title, above, children }: Readonly<SummaryPanelProps>) {
  return (
    <Stack component="aside" aria-label={title} sx={{ gap: '16px', '& .MuiDivider-root': { borderColor: T.border } }}>
      {above ? <Box sx={{ ...CARD_SX, p: '16px' }}>{above}</Box> : null}
      <Box sx={{ ...CARD_SX, p: '20px' }}>
        <Typography variant="h3" component="h2" sx={{ fontSize: { md: '1.25rem' }, mb: '16px' }}>
          {title}
        </Typography>
        {children}
      </Box>
    </Stack>
  );
}

interface SummaryRowProps {
  label: string;
  value: string;
  /** The line everything adds up to. */
  strong?: boolean;
}

/** One line of an order's money. */
export function SummaryRow({ label, value, strong = false }: Readonly<SummaryRowProps>) {
  const type = strong ? { fontSize: '1.375rem', fontWeight: 600 } : { fontSize: '1rem', fontWeight: 400 };
  return (
    <Stack direction="row" sx={{ justifyContent: 'space-between', gap: '16px', py: strong ? '4px' : 0 }}>
      <Typography sx={type}>{label}</Typography>
      <Typography sx={type}>{value}</Typography>
    </Stack>
  );
}
