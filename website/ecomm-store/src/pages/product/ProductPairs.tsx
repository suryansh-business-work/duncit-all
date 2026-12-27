import { Fragment, useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Box, Link, Stack, Typography } from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import { DuncitButton } from '@duncit/buttons';

import { useCart } from '../../app/providers/CartProvider';
import { StoreImage } from '../../components/StoreImage';
import { PRODUCT_PAIRS } from '../../graphql/combos';
import type { StoreProduct, StoreVariant } from '../../graphql/product';
import { useMoney } from '../../lib/money';
import { paths } from '../../lib/paths';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';

interface Piece {
  id: string;
  variantId: string;
  title: string;
  slug: string;
  image: string;
  price: number;
}

function PieceCard({ piece, linked }: Readonly<{ piece: Piece; linked: boolean }>) {
  const money = useMoney();
  return (
    <Box sx={{ flex: '1 1 0', minWidth: 0, maxWidth: 190 }}>
      <Box sx={{ bgcolor: T.brandTint, borderRadius: `${T.radius.panel}px`, overflow: 'hidden' }}>
        <StoreImage src={piece.image} alt="" width={190} height={210} />
      </Box>
      <Typography sx={{ mt: '10px', fontWeight: 600, fontSize: '0.9375rem', lineHeight: 1.3 }}>
        {linked ? (
          <Link component={RouterLink} to={paths.product(piece.slug)} underline="hover">
            {piece.title}
          </Link>
        ) : (
          piece.title
        )}
      </Typography>
      <Typography sx={{ color: T.muted }}>{money(piece.price)}</Typography>
    </Box>
  );
}

/** "Goes well with it": this product and up to two the operator picked, bought together in one tap. */
export function ProductPairs({ product, variant }: Readonly<{ product: StoreProduct; variant: StoreVariant | null }>) {
  const { t } = useStoreT();
  const money = useMoney();
  const { addToCart, setDrawerOpen } = useCart();
  const { data } = useQuery(PRODUCT_PAIRS, { variables: { product_id: product.id } });
  const [busy, setBusy] = useState(false);
  const others = (data?.storeProductPairs ?? []).slice(0, 2);
  const chosen = variant ?? product;
  if (others.length === 0 || !chosen.in_stock || (product.has_variants && !variant)) return null;
  const pieces: Piece[] = [
    { id: product.id, variantId: variant?.id ?? '', title: product.title, slug: product.slug, image: product.image_url, price: chosen.price },
    ...others.map((card) => ({ id: card.id, variantId: card.lead_variant_id, title: card.title, slug: card.slug, image: card.image_url, price: card.price })),
  ];
  const addAll = async () => {
    setBusy(true);
    let all = true;
    // One after another: each answer replaces the cart, so two at once could show the older one.
    for (const piece of pieces) all = (await addToCart(piece.id, piece.variantId, 1, { openDrawer: false })) && all;
    setBusy(false);
    if (all) setDrawerOpen(true);
  };
  return (
    <Box component="section" aria-labelledby="goes-well-heading" sx={{ bgcolor: T.surface, borderRadius: `${T.radius.card}px`, p: { xs: '20px', md: '36px 44px' } }}>
      <Typography id="goes-well-heading" variant="h2" sx={{ fontSize: { xs: '1.75rem', md: '2.25rem' }, mb: '20px' }}>
        {t('ecommStore.cart.goesWell')}
      </Typography>
      <Stack direction={{ xs: 'column', md: 'row' }} sx={{ gap: { xs: '24px', md: '40px' }, justifyContent: 'space-between', alignItems: { md: 'center' } }}>
        <Stack direction="row" sx={{ flexGrow: 1, gap: { xs: '6px', md: '18px' }, alignItems: 'flex-start' }}>
          {pieces.map((piece, index) => (
            <Fragment key={piece.id}>
              {index > 0 ? <AddRoundedIcon aria-hidden sx={{ alignSelf: 'center', mb: '56px', color: T.muted }} /> : null}
              <PieceCard piece={piece} linked={index > 0} />
            </Fragment>
          ))}
        </Stack>
        <Stack sx={{ gap: '10px', alignItems: { xs: 'stretch', md: 'flex-start' }, minWidth: { md: 240 } }}>
          <Typography sx={{ color: T.muted }}>{t('ecommStore.product.allTogether', { vars: { count: pieces.length } })}</Typography>
          <Typography sx={{ fontWeight: 600, fontSize: '2.25rem', lineHeight: 1.1 }}>{money(pieces.reduce((sum, piece) => sum + piece.price, 0))}</Typography>
          <DuncitButton variant="contained" size="large" loading={busy} onClick={addAll}>
            {t('ecommStore.product.addAll', { vars: { count: pieces.length } })}
          </DuncitButton>
        </Stack>
      </Stack>
    </Box>
  );
}
