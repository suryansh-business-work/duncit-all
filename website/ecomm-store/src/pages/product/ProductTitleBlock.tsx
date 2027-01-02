import { Box, Stack, Typography } from '@mui/material';
import { markdownToPlainText } from '@duncit/utils';

import { RatingSummary } from '../../components/RatingSummary';
import { WishlistButton } from '../../components/product-card/WishlistButton';
import type { StoreProduct } from '../../graphql/product';
import { STORE_TOKENS as T } from '../../theme/tokens';

/** The name and the heart, the pack size when the product has no sizes to pick, the rating and the short pitch. */
export function ProductTitleBlock({ product }: Readonly<{ product: StoreProduct }>) {
  return (
    <Box>
      <Stack direction="row" sx={{ alignItems: 'flex-start', justifyContent: 'space-between', gap: '16px' }}>
        <Typography variant="h1" sx={{ fontSize: { xs: '2.125rem', md: '2.875rem' } }}>
          {product.title}
        </Typography>
        <WishlistButton productId={product.id} productTitle={product.title} sx={{ width: 44, height: 44, flexShrink: 0, bgcolor: T.surface, color: T.ink }} />
      </Stack>
      {product.weight_volume && !product.has_variants ? <Typography sx={{ mt: '8px', color: T.subtle }}>{product.weight_volume}</Typography> : null}
      <RatingSummary rating={product.rating} count={product.rating_count} size="medium" />
      {product.short_description ? <Typography sx={{ mt: '18px', color: T.muted, fontSize: { md: '1.125rem' } }}>{markdownToPlainText(product.short_description)}</Typography> : null}
    </Box>
  );
}
