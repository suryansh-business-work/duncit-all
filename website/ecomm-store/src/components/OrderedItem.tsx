import type { ReactNode } from 'react';
import { Box, Stack, Typography } from '@mui/material';

import { STORE_TOKENS as T } from '../theme/tokens';
import { StoreImage } from './StoreImage';

interface OrderedItemProps {
  name: string;
  /** The size and how many. */
  detail: string;
  image: string;
  total: string;
  /** What can still be changed about it, under the words. */
  children?: ReactNode;
}

/** One product inside a summary panel: a small photo, its name and size, and what it comes to. */
export function OrderedItem({ name, detail, image, total, children }: Readonly<OrderedItemProps>) {
  return (
    <Stack component="li" direction="row" sx={{ alignItems: 'center', gap: '14px' }}>
      <Box sx={{ width: 64, flexShrink: 0, borderRadius: '12px', overflow: 'hidden', bgcolor: T.brandTint }}>
        <StoreImage src={image} alt="" width={64} height={64} />
      </Box>
      <Box sx={{ flexGrow: 1, minWidth: 0 }}>
        <Typography>{name}</Typography>
        <Typography sx={{ color: T.muted, fontSize: '0.9375rem' }}>{detail}</Typography>
        {children}
      </Box>
      <Typography sx={{ fontWeight: 600 }}>{total}</Typography>
    </Stack>
  );
}
