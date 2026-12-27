import { useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { Alert, Box, Link, Typography } from '@mui/material';
import { CartQuantityControl } from '@duncit/ui';

import type { StoreCartLine, StoreLineIssue } from '../../graphql/cart';
import { useCart } from '../../app/providers/CartProvider';
import { useMoney } from '../../lib/money';
import { paths } from '../../lib/paths';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { StoreImage } from '../StoreImage';
import { setUnits } from './cartSets';
import { useCartControlLabels } from './useCartControlLabels';

const ISSUE_KEYS: Record<StoreLineIssue, string> = {
  UNAVAILABLE: 'ecommStore.cart.issue.unavailable',
  VARIANT_GONE: 'ecommStore.cart.issue.variantGone',
  OUT_OF_STOCK: 'ecommStore.cart.issue.outOfStock',
  QTY_REDUCED: 'ecommStore.cart.issue.qtyReduced',
};

/** The /cart page's row on a desktop: photo, words, quantity and total in one line. */
const ROOMY_SX = {
  gridTemplateColumns: { xs: '88px minmax(0, 1fr) auto', md: '120px minmax(0, 1fr) auto minmax(72px, auto)' },
  gridTemplateAreas: { xs: '"photo words words" "photo qty total" "issue issue issue"', md: '"photo words qty total" "issue issue issue issue"' },
  columnGap: { xs: '14px', md: '24px' },
  py: '24px',
} as const;

/** The drawer's row, and a phone's: the quantity and total under the words. */
const COMPACT_SX = {
  gridTemplateColumns: '88px minmax(0, 1fr) auto',
  gridTemplateAreas: '"photo words words" "photo qty total" "issue issue issue"',
  columnGap: '14px',
  py: '18px',
} as const;

const ROOMY_QUANTITY_SX = { width: { xs: 120, md: 140 }, height: { xs: 44, md: 52 } } as const;

const QUANTITY_SX = { bgcolor: T.surface, border: 1, borderColor: T.inputBorder, borderRadius: T.radius.pill, justifyContent: 'space-between', width: 120, height: 44 } as const;

interface CartLineRowProps {
  line: StoreCartLine;
  /** Units that belong to the set this row sits in: they stay until the set goes. */
  own?: number;
  /** Units of the same product another set in the cart holds; they are shown there. */
  elsewhere?: number;
  roomy?: boolean;
}

/** One cart line: what, how many, the line total, and anything stopping its purchase. */
export function CartLineRow({ line, own = 0, elsewhere = 0, roomy = false }: Readonly<CartLineRowProps>) {
  const { t } = useStoreT();
  const money = useMoney();
  const { setQty } = useCart();
  const name = line.name || t('ecommStore.cart.unnamed');
  const labels = useCartControlLabels(name);
  const [busy, setBusy] = useState(false);
  // setQty reports its own failure (toast) and resolves false.
  const change = async (next: number) => {
    setBusy(true);
    try {
      await setQty(line.product_id, line.variant_id, next + elsewhere);
    } finally {
      setBusy(false);
    }
  };
  const remove = () => setQty(line.product_id, line.variant_id, 0);
  const canStep = line.issue !== 'UNAVAILABLE' && line.issue !== 'VARIANT_GONE' && line.max_qty > 0;
  const photo = roomy ? { width: 120, height: 140 } : { width: 88, height: 104 };
  return (
    <Box component="li" sx={{ display: 'grid', alignItems: 'center', rowGap: '8px', borderTop: 1, borderColor: T.border, ...(roomy ? ROOMY_SX : COMPACT_SX) }}>
      <Box sx={{ gridArea: 'photo', alignSelf: 'start', bgcolor: T.brandTint, borderRadius: `${T.radius.control}px`, overflow: 'hidden' }}>
        <StoreImage src={line.image_url} alt={name} {...photo} />
      </Box>
      <Box sx={{ gridArea: 'words', minWidth: 0 }}>
        {line.slug ? (
          <Link component={RouterLink} to={paths.product(line.slug)} sx={{ fontWeight: 600, fontSize: roomy ? '1.125rem' : '1rem', lineHeight: 1.3 }}>
            {name}
          </Link>
        ) : (
          <Typography sx={{ fontWeight: 600 }}>{name}</Typography>
        )}
        {line.variant_label ? <Typography sx={{ color: T.subtle }}>{line.variant_label}</Typography> : null}
        {line.quantity > 1 ? <Typography sx={{ color: T.subtle, fontSize: '0.9375rem' }}>{t('ecommStore.cart.unitPrice', { vars: { price: money(line.unit_price) } })}</Typography> : null}
        {own > 0 ? (
          <Typography sx={{ color: T.subtle, fontSize: '0.9375rem' }}>{setUnits(t, own, line.quantity)}</Typography>
        ) : (
        <Link component="button" type="button" onClick={remove} aria-label={t('ecommStore.cart.remove', { vars: { name } })} sx={{ display: 'block', color: T.subtle, fontSize: '0.9375rem', minHeight: 32, textDecoration: 'underline' }}>
          {t('ecommStore.cart.removeShort')}
        </Link>
        )}
      </Box>
      <Box sx={{ gridArea: 'qty' }}>
        {canStep ? <CartQuantityControl quantity={line.quantity} min={own} max={line.max_qty - elsewhere} labels={labels} onChange={change} busy={busy} testIdPrefix="cart-line" sx={{ ...QUANTITY_SX, ...(roomy ? ROOMY_QUANTITY_SX : {}) }} /> : null}
      </Box>
      <Typography sx={{ gridArea: 'total', textAlign: 'right', fontWeight: 600, fontSize: '1.25rem' }}>{money(line.line_total)}</Typography>
      {line.issue ? (
        <Alert severity="warning" sx={{ gridArea: 'issue' }}>
          {t(ISSUE_KEYS[line.issue], { vars: { qty: line.quantity, requested: line.requested_qty } })}
        </Alert>
      ) : null}
    </Box>
  );
}
