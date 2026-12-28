import { useEffect, useRef, useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { Box, Typography } from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import { DuncitButton } from '@duncit/buttons';
import { CartControlNoticeChip, CartQuantityControl, useCartControlNotice } from '@duncit/ui';
import type { CartControlLabels } from '@duncit/utils';

import type { StoreProductCard } from '../../graphql/catalog';
import { useCart } from '../../app/providers/CartProvider';
import { useStoreSettings } from '../../app/providers/StoreSettingsProvider';
import { paths } from '../../lib/paths';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { useCartControlLabels } from '../cart/useCartControlLabels';

const NOTICE_CENTRED = { top: '50%', transform: 'translate(-50%, -50%)' } as const;

const QUANTITY_SX = { height: 44, borderRadius: T.radius.pill, justifyContent: 'space-between', px: 0.5 } as const;

/** "+ Add"; on a phone the plus alone, in a 44px circle. */
const ADD_SX = {
  minWidth: 44,
  px: { xs: 0, md: '18px' },
  pl: { md: '14px' },
  gap: '6px',
  fontSize: '0.9375rem',
  '& > span': { display: { xs: 'none', md: 'inline' } },
} as const;

/** The cart line holding exactly what the card shows; for a product with options, the variant it prices. */
function useCardLine(product: StoreProductCard) {
  const { cart } = useCart();
  return cart?.lines.find((line) => line.product_id === product.id && line.variant_id === product.lead_variant_id);
}

/**
 * The card's cart control: "Add" until the product is in
 * the cart, then the bin / count / "+" pill stepping that line in place. The
 * cart drawer stays shut; the notice over the photo is the feedback. Held
 * `busy` while a change is in flight so a double tap cannot add two. Swapping
 * one control for the other hands keyboard focus across instead of dropping
 * it. Out of stock: the words, and the way to the page that
 * takes an email for when it is back.
 */
export function CardCartControl({ product }: Readonly<{ product: StoreProductCard }>) {
  const { t } = useStoreT();
  const { addToCart, setQty } = useCart();
  const settings = useStoreSettings();
  const labels = useCartControlLabels(product.title);
  const line = useCardLine(product);
  const [busy, setBusy] = useState(false);
  const shell = useRef<HTMLDivElement>(null);
  const handOff = useRef(false);
  const inCart = Boolean(line);

  useEffect(() => {
    if (!handOff.current) return;
    handOff.current = false;
    const buttons = Array.from(shell.current?.querySelectorAll('button') ?? []);
    buttons.at(-1)?.focus();
  }, [inCart]);

  if (!product.in_stock) {
    return (
      <Box sx={{ flexShrink: 0 }}>
        <Typography sx={{ color: T.subtle, fontWeight: 500, fontSize: '0.9375rem' }}>{t('ecommStore.card.outOfStock')}</Typography>
        <DuncitButton component={RouterLink} to={paths.product(product.slug)} variant="outlined" aria-label={t('ecommStore.card.notifyNamed', { vars: { name: product.title } })} sx={{ mt: '6px' }}>
          {t('ecommStore.card.notify')}
        </DuncitButton>
      </Box>
    );
  }

  const change = async (next: number) => {
    if (busy) return;
    setBusy(true);
    // Adding the first unit or taking the last away swaps the control under the focus.
    handOff.current = !line || next === 0;
    try {
      // Both report their own failure (toast) and resolve false, and then nothing swaps.
      const done = line
        ? await setQty(product.id, product.lead_variant_id, next)
        : await addToCart(product.id, product.lead_variant_id, next, { openDrawer: false });
      if (!done) handOff.current = false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box ref={shell} sx={{ flexShrink: 0 }}>
      {line ? (
        <CartQuantityControl
          quantity={line.quantity}
          // Once in the cart the line carries the server's own limit (order cap and stock).
          max={line.max_qty}
          // A product inside a set leaves only with the set.
          min={line.set_quantity}
          labels={labels}
          onChange={change}
          busy={busy}
          testIdPrefix="product-card"
          sx={QUANTITY_SX}
        />
      ) : (
        <DuncitButton
          variant="contained"
          aria-label={t('ecommStore.card.addNamed', { vars: { name: product.title } })}
          aria-disabled={busy || undefined}
          // Nothing may be bought when the per-line cap is zero.
          disabled={settings.max_qty_per_line <= 0}
          onClick={() => change(1)}
          data-testid="product-card-add"
          sx={ADD_SX}
        >
          <AddRoundedIcon fontSize="small" aria-hidden />
          <span>{t('ecommStore.card.add')}</span>
        </DuncitButton>
      )}
    </Box>
  );
}

function Notice({ quantity, labels }: Readonly<{ quantity: number; labels: CartControlLabels }>) {
  const notice = useCartControlNotice(quantity);
  return <CartControlNoticeChip notice={notice} labels={labels} testId="product-card-notice" sx={NOTICE_CENTRED} />;
}

/**
 * "Item added" / "Item removed" over the card's photo. Mounted only once the
 * cart has loaded: a product already in the cart was not just added.
 */
export function CardCartNotice({ product }: Readonly<{ product: StoreProductCard }>) {
  const { loading } = useCart();
  const labels = useCartControlLabels(product.title);
  const line = useCardLine(product);
  if (loading) return null;
  return <Notice quantity={line?.quantity ?? 0} labels={labels} />;
}
