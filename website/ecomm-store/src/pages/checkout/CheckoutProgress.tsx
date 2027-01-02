import { Box, Typography } from '@mui/material';

import { STORE_TOKENS as T } from '../../theme/tokens';

/** The bar over the steps: how far the checkout has come. The steps themselves say it to a screen reader. */
export function CheckoutProgress({ labels, current }: Readonly<{ labels: string[]; current: number }>) {
  return (
    <Box aria-hidden data-testid="checkout-progress" sx={{ display: 'grid', gridTemplateColumns: `repeat(${labels.length}, minmax(0, 1fr))`, gap: '8px', pt: '16px' }}>
      {labels.map((label, index) => (
        <Box key={label} data-reached={index <= current}>
          <Box sx={{ height: 6, borderRadius: T.radius.pill, bgcolor: index <= current ? T.brand : T.soft }} />
          <Typography sx={{ pt: '8px', fontSize: '0.75rem', fontWeight: index === current ? 700 : 400, color: index <= current ? T.ink : T.subtle }}>
            {label}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}
