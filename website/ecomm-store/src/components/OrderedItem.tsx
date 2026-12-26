import { Box, Stack, Typography } from '@mui/material';

import { STORE_TOKENS as T } from '../theme/tokens';
import { StoreImage } from './StoreImage';

interface OrderedItemProps {
  name: string;
  /** The size and how many. */
  detail: string;
  image: string;
  total: string;
}

/** One product inside a summary panel: a small photo, its name and size, and what it comes to. */
export function OrderedItem({ name, detail, image, total }: Readonly<OrderedItemProps>) {
  return (
    <Stack component="li" direction="row" sx={{ alignItems: 'center', gap: '14px' }}>
      <Box sx={{ width: 56, flexShrink: 0, borderRadius: '8px', overflow: 'hidden', bgcolor: T.surface }}>
        <StoreImage src={image} alt="" width={56} height={64} />
      </Box>
      <Box sx={{ flexGrow: 1, minWidth: 0 }}>
        <Typography>{name}</Typography>
        <Typography sx={{ color: T.muted, fontSize: '0.9375rem' }}>{detail}</Typography>
      </Box>
      <Typography sx={{ fontWeight: 600 }}>{total}</Typography>
    </Stack>
  );
}
