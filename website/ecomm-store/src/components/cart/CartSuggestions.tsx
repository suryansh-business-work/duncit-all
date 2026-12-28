import { useEffect, useRef, useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Box, Link, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';

import { useCart } from '../../app/providers/CartProvider';
import { CART_SUGGESTIONS } from '../../graphql/combos';
import type { StoreCartLine } from '../../graphql/cart';
import type { StoreProductCard } from '../../graphql/catalog';
import { logFailure } from '../../lib/log';
import { useMoney } from '../../lib/money';
import { paths } from '../../lib/paths';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { StoreImage } from '../StoreImage';

function Suggestion({ product }: Readonly<{ product: StoreProductCard }>) {
  const { t } = useStoreT();
  const money = useMoney();
  const { addToCart, setDrawerOpen } = useCart();
  const [busy, setBusy] = useState(false);
  const add = async () => {
    setBusy(true);
    await addToCart(product.id, product.lead_variant_id, 1, { openDrawer: false });
    setBusy(false);
  };
  return (
    <Stack component="li" direction="row" sx={{ alignItems: 'center', gap: '12px', bgcolor: T.surface, borderRadius: `${T.radius.control}px`, p: '10px' }}>
      <Box sx={{ width: 56, flexShrink: 0, bgcolor: T.brandTint, borderRadius: `${T.radius.control}px`, overflow: 'hidden' }}>
        <StoreImage src={product.image_url} alt="" width={56} height={62} />
      </Box>
      <Box sx={{ flexGrow: 1, minWidth: 0 }}>
        <Link component={RouterLink} to={paths.product(product.slug)} onClick={() => setDrawerOpen(false)} underline="hover" sx={{ fontWeight: 600, fontSize: '0.9375rem', lineHeight: 1.3 }}>
          {product.title}
        </Link>
        <Typography sx={{ color: T.muted, fontSize: '0.9375rem' }}>{money(product.price)}</Typography>
      </Box>
      <DuncitButton variant="outlined" loading={busy} onClick={add} aria-label={t('ecommStore.card.addNamed', { vars: { name: product.title } })} sx={{ flexShrink: 0 }}>
        {t('ecommStore.card.add')}
      </DuncitButton>
    </Stack>
  );
}

/** "Goes well with it": at most two products for this cart, asked again whenever what is in it changes. */
export function CartSuggestions({ lines }: Readonly<{ lines: StoreCartLine[] }>) {
  const { t } = useStoreT();
  const { cartToken } = useCart();
  const { data, refetch } = useQuery(CART_SUGGESTIONS, { variables: { cart_token: cartToken }, fetchPolicy: 'cache-and-network' });
  const holding = lines.map((line) => line.product_id).join();
  const askedFor = useRef(holding);
  useEffect(() => {
    if (askedFor.current === holding) return;
    askedFor.current = holding;
    refetch().catch(logFailure('cart', 'suggestions'));
  }, [holding, refetch]);
  const products = data?.storeCartSuggestions ?? [];
  if (products.length === 0) return null;
  return (
    <Box component="section" aria-label={t('ecommStore.cart.goesWell')} sx={{ bgcolor: T.brandTint, borderRadius: `${T.radius.card}px`, p: 2, my: 2 }}>
      <Typography component="h3" sx={{ fontWeight: 600, fontSize: '1.125rem' }}>
        {t('ecommStore.cart.goesWell')}
      </Typography>
      <Stack component="ul" sx={{ listStyle: 'none', p: 0, m: 0, mt: '12px', gap: '10px' }}>
        {products.map((product) => (
          <Suggestion key={product.id} product={product} />
        ))}
      </Stack>
    </Box>
  );
}
