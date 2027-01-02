import { Box, Stack, Typography } from '@mui/material';
import { markdownToPlainText } from '@duncit/utils';

import { RatingSummary } from '../../components/RatingSummary';
import { WishlistButton } from '../../components/product-card/WishlistButton';
import type { StoreProduct } from '../../graphql/product';
import { STORE_TOKENS as T } from '../../theme/tokens';

/** The name and the heart, the pack size when the product has no sizes to pick, and the rating. */
export function ProductTitleBlock({ product }: Readonly<{ product: StoreProduct }>) {
  return (
    <Box sx={{ pt: '8px' }}>
      <Stack direction="row" sx={{ alignItems: 'flex-start', justifyContent: 'space-between', gap: '16px' }}>
        <Typography variant="h1" sx={{ fontSize: { xs: '1.75rem', md: '3rem' } }}>
          {product.title}
        </Typography>
        <WishlistButton productId={product.id} productTitle={product.title} sx={{ width: 44, height: 44, flexShrink: 0, bgcolor: T.surface, color: T.ink }} />
      </Stack>
      {product.weight_volume && !product.has_variants ? <Typography sx={{ mt: '8px', color: T.subtle }}>{product.weight_volume}</Typography> : null}
      <RatingSummary rating={product.rating} count={product.rating_count} size="medium" />
    </Box>
  );
}

/** The short pitch, under what it takes to buy. */
export function ProductPitch({ product }: Readonly<{ product: StoreProduct }>) {
  if (!product.short_description) return null;
  return <Typography sx={{ mt: '18px', color: T.muted }}>{markdownToPlainText(product.short_description)}</Typography>;
}
