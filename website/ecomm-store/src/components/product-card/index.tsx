import { Link as RouterLink } from 'react-router';
import { Box, Link, Stack } from '@mui/material';

import type { StoreProductCard } from '../../graphql/catalog';
import { paths } from '../../lib/paths';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { StoreImage } from '../StoreImage';
import { CardCartControl, CardCartNotice } from './CardCartControl';
import { CardPrice, CardRating } from './CardPrice';
import { CardSubtitle } from './CardSubtitle';
import { CardTags } from './CardTags';
import { useCardSize } from './useCardSize';
import { WishlistButton } from './WishlistButton';

/** What the picture is asked for; on the card it sits inside the photo panel, never cut. */
const PHOTO = { width: 296, height: 250 } as const;

/** Measured off the panel itself, so a tall photo is shrunk to fit and never cut. */
const PHOTO_SX = { position: 'absolute', left: '9%', top: 'calc(10% + 7px)', width: '82%', height: '80%', aspectRatio: 'auto' } as const;

const HOVER_SWAP_SX = {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  aspectRatio: 'auto',
  bgcolor: T.brandTint,
  opacity: 0,
  transition: 'opacity 200ms ease',
  '.product-card:hover &, .product-card:focus-within &': { opacity: 1 },
} as const;

/** One line on a wide card, two on a narrow one, so a row of cards lines up. */
const TITLE_SX = {
  fontWeight: 700,
  fontSize: { xs: '0.875rem', md: '1rem' },
  lineHeight: 1.3,
  color: T.ink,
  display: '-webkit-box',
  WebkitLineClamp: { xs: 2, md: 1 },
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
  minHeight: { xs: '2.6em', md: '1.3em' },
} as const;

/**
 * The shelf card: the photo with its corner words and heart, the name, rating and
 * size line, then the price beside a round "add" button (the quantity pill once it is in the cart).
 */
export function ProductCard({ product }: Readonly<{ product: StoreProductCard }>) {
  const { options, chosen, pick, sized } = useCardSize(product);
  return (
    <Stack
      component="article"
      className="product-card"
      // relative: the price's words for a screen reader sit inside the card, so a rail clips them with it.
      sx={{ position: 'relative', height: '100%', minWidth: 0, gap: '8px', bgcolor: T.surface, border: 1, borderColor: T.border, borderRadius: `${T.radius.card}px`, p: { xs: '8px', md: '12px' } }}
    >
      <Box sx={{ position: 'relative', height: { xs: 150, md: 250 }, bgcolor: T.brandTint, borderRadius: `${T.radius.panel}px`, overflow: 'hidden' }}>
        <Link component={RouterLink} to={paths.product(product.slug)} tabIndex={-1} aria-hidden underline="none" sx={{ display: 'block', position: 'absolute', inset: 0 }}>
          <StoreImage src={product.image_url} alt={product.title} {...PHOTO} sx={PHOTO_SX} />
          {product.hover_image_url ? <StoreImage src={product.hover_image_url} alt="" {...PHOTO} sx={HOVER_SWAP_SX} /> : null}
        </Link>
        <CardTags product={sized} />
        <WishlistButton productId={product.id} productTitle={product.title} sx={{ position: 'absolute', top: 4, right: 4, width: 44, height: 44, color: T.ctaInk, '& .MuiSvgIcon-root': { fontSize: 18 } }} />
        <CardCartNotice product={sized} />
      </Box>
      <Stack sx={{ minWidth: 0, px: '4px', gap: '2px' }}>
        <Link component={RouterLink} to={paths.product(product.slug)} underline="hover" sx={TITLE_SX}>
          {product.title}
        </Link>
        <CardRating product={product} />
        <CardSubtitle product={product} options={options} chosen={chosen} onPick={pick} />
      </Stack>
      <Stack direction="row" sx={{ mt: 'auto', pl: '4px', minHeight: 44, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px' }}>
        <CardPrice product={sized} />
        <CardCartControl key={sized.lead_variant_id} product={sized} />
      </Stack>
    </Stack>
  );
}
