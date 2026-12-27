import { Link as RouterLink } from 'react-router';
import { Box, Chip, Link, Stack } from '@mui/material';

import type { StoreProductCard } from '../../graphql/catalog';
import { paths } from '../../lib/paths';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T, tintAt } from '../../theme/tokens';
import { StoreImage } from '../StoreImage';
import { CardCartControl, CardCartNotice } from './CardCartControl';
import { CardPrice, CardRating } from './CardPrice';
import { WishlistButton } from './WishlistButton';

/** The photo panel: 296 by 360 on a desktop rail; a grid keeps the same shape at its own width. */
const PHOTO = { width: 296, height: 360 } as const;
const PHOTO_SX = { objectFit: 'cover' } as const;

const HOVER_SWAP_SX = {
  ...PHOTO_SX,
  position: 'absolute',
  inset: 0,
  opacity: 0,
  transition: 'opacity 200ms ease',
  '.product-card:hover &, .product-card:focus-within &': { opacity: 1 },
} as const;

const TITLE_SX = {
  fontWeight: 500,
  fontSize: '1.0625rem',
  lineHeight: 1.35,
  display: '-webkit-box',
  WebkitLineClamp: 2,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
  minHeight: '2.7em',
} as const;

const BADGE_SX = {
  position: 'absolute',
  top: 12,
  left: 12,
  height: 32,
  maxWidth: 'calc(100% - 80px)',
  bgcolor: T.navBar,
  color: T.onBrand,
  fontWeight: 600,
  fontSize: '0.875rem',
} as const;

/** The one tag a card carries: "Bestseller" when units sold say so, else that few are left. */
const badgeKey = (product: StoreProductCard): string => {
  if (product.is_bestseller) return 'ecommStore.card.bestseller';
  return product.low_stock && product.in_stock ? 'ecommStore.card.lowStock' : '';
};

/**
 * The shelf card: the photo with its badge and heart, the name and rating, then
 * the price beside a small "Add" button (the quantity pill once it is in the cart).
 */
export function ProductCard({ product }: Readonly<{ product: StoreProductCard }>) {
  const { t } = useStoreT();
  const badge = badgeKey(product);
  return (
    <Stack component="article" className="product-card" sx={{ height: '100%' }}>
      <Box sx={{ position: 'relative', bgcolor: tintAt(0), borderRadius: { xs: `${T.radius.panel}px`, md: `${T.radius.card}px` }, overflow: 'hidden' }}>
        <Link component={RouterLink} to={paths.product(product.slug)} tabIndex={-1} aria-hidden underline="none">
          <StoreImage src={product.image_url} alt={product.title} {...PHOTO} sx={PHOTO_SX} />
          {product.hover_image_url ? <StoreImage src={product.hover_image_url} alt="" {...PHOTO} sx={HOVER_SWAP_SX} /> : null}
        </Link>
        {badge ? <Chip label={t(badge)} sx={BADGE_SX} /> : null}
        <WishlistButton
          productId={product.id}
          productTitle={product.title}
          sx={{ position: 'absolute', top: 12, right: 12, width: 44, height: 44, bgcolor: T.surface, color: T.ink, '&:hover': { bgcolor: T.surface } }}
        />
        <CardCartNotice product={product} />
      </Box>
      <Stack sx={{ minWidth: 0, flexGrow: 1, pt: '16px', gap: '6px' }}>
        <Link component={RouterLink} to={paths.product(product.slug)} underline="hover" sx={TITLE_SX}>
          {product.title}
        </Link>
        <CardRating product={product} />
        <Stack direction="row" sx={{ mt: 'auto', pt: '4px', minHeight: 54, alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px' }}>
          <CardPrice product={product} />
          <CardCartControl product={product} />
        </Stack>
      </Stack>
    </Stack>
  );
}
