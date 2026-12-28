import { Box, Stack, Typography } from '@mui/material';
import StarRoundedIcon from '@mui/icons-material/StarRounded';

import type { StoreProductCard } from '../../graphql/catalog';
import { useMoney } from '../../lib/money';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { Mrp, PriceDrop } from '../PriceNotes';

/** "1.2K" for 1,234, in the shopper's own number format. */
const COMPACT = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 });

/** Star, 4.8 (1.2K): one image for assistive technology, read as the full sentence. */
export function CardRating({ product }: Readonly<{ product: StoreProductCard }>) {
  const { t } = useStoreT();
  if (product.rating_count <= 0) return null;
  const rating = product.rating.toFixed(1);
  return (
    <Stack
      direction="row"
      spacing={0.5}
      role="img"
      aria-label={t('ecommStore.rating.summary', { vars: { rating, count: product.rating_count } })}
      sx={{ alignItems: 'center' }}
    >
      <StarRoundedIcon sx={{ fontSize: 18, color: T.ink }} aria-hidden />
      <Typography variant="body2" sx={{ fontWeight: 800 }} aria-hidden>
        {rating}
      </Typography>
      <Typography variant="body2" color="text.secondary" aria-hidden>
        {t('ecommStore.card.ratingCount', { vars: { count: COMPACT.format(product.rating_count) } })}
      </Typography>
    </Stack>
  );
}

/** The price with the MRP beside it, then what it is down from and any offer. */
export function CardPrice({ product }: Readonly<{ product: StoreProductCard }>) {
  const { t } = useStoreT();
  const money = useMoney();
  // A product with sizes shows its cheapest one's price.
  const price = product.has_variants ? t('ecommStore.price.from', { vars: { price: money(product.price) } }) : money(product.price);
  return (
    <Box sx={{ minWidth: 0 }}>
      <Stack direction="row" useFlexGap sx={{ alignItems: 'baseline', flexWrap: 'wrap', columnGap: '8px' }}>
        <Typography sx={{ fontWeight: 600, fontSize: '1.3125rem', lineHeight: 1.2 }}>{price}</Typography>
        <Mrp price={product.price} mrp={product.mrp} />
      </Stack>
      <PriceDrop pct={product.discount_pct} lowest={product.lowest_price_30d} />
      {product.offer_text ? (
        <Typography sx={{ fontWeight: 600, fontSize: '0.875rem' }} data-testid="product-card-offer">
          {product.offer_text}
        </Typography>
      ) : null}
    </Box>
  );
}
