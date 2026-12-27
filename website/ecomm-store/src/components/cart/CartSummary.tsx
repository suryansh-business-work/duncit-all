import { Link as RouterLink } from 'react-router';
import { Alert, Divider, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';

import type { StoreCart } from '../../graphql/cart';
import { useMoney } from '../../lib/money';
import { paths } from '../../lib/paths';
import { usePincode } from '../../lib/usePincode';
import { useStoreT } from '../../i18n';
import { LocationNeeded } from '../LocationNeeded';
import { SummaryRow } from '../SummaryPanel';
import { ComboSavings } from './ComboSavings';
import { CouponForm } from './coupon-form';
import { FreeShippingBar } from './FreeShippingBar';
import { hasFreeDelivery } from './freeDelivery';

/** Free-delivery progress, the coupon, and every line under the goods. `freeDeliveryTold`: the page says it already. */
export function CartSums({ cart, freeDeliveryTold = false }: Readonly<{ cart: StoreCart; freeDeliveryTold?: boolean }>) {
  const { t } = useStoreT();
  const money = useMoney();
  const freeDelivery = hasFreeDelivery(cart);
  return (
    <Stack spacing={1.75}>
      {freeDelivery && freeDeliveryTold ? null : <FreeShippingBar cart={cart} />}
      <CouponForm cart={cart} />
      <SummaryRow label={t('ecommStore.cart.itemsTotal')} value={money(cart.items_total)} />
      {cart.savings > 0 ? <SummaryRow label={t('ecommStore.cart.savings')} value={money(cart.savings)} /> : null}
      <ComboSavings combos={cart.combos} />
      {cart.coupon_discount > 0 ? <SummaryRow label={t('ecommStore.cart.couponDiscount')} value={`-${money(cart.coupon_discount)}`} /> : null}
      {freeDelivery ? <SummaryRow label={t('ecommStore.quote.shipping')} value={t('ecommStore.quote.free')} /> : null}
    </Stack>
  );
}

/** What is left to pay, anything in the way of it, and the checkout button. */
export function CartCheckout({ cart, onCheckout }: Readonly<{ cart: StoreCart; onCheckout?: () => void }>) {
  const { t } = useStoreT();
  const money = useMoney();
  const [pincode] = usePincode();
  const belowMinimum = cart.min_order_value > 0 && cart.items_total < cart.min_order_value;
  const blocked = belowMinimum || cart.has_issues || cart.item_count === 0;
  const payable = Math.max(0, cart.items_total - cart.combo_discount - cart.coupon_discount);
  return (
    <Stack spacing={1.75}>
      <SummaryRow label={t('ecommStore.cart.subtotal')} value={money(payable)} strong />
      {hasFreeDelivery(cart) ? null : (
        <Typography color="text.secondary" sx={{ fontSize: '0.9375rem' }}>
          {t('ecommStore.cart.shippingAtCheckout')}
        </Typography>
      )}
      {belowMinimum ? (
        <Alert severity="info">
          {t('ecommStore.cart.minOrder', { vars: { amount: money(cart.min_order_value) } })}
        </Alert>
      ) : null}
      {cart.has_issues ? <Alert severity="warning">{t('ecommStore.cart.fixIssues')}</Alert> : null}
      {pincode || blocked ? (
        <DuncitButton
          component={RouterLink}
          to={paths.checkout}
          variant="contained"
          size="large"
          fullWidth
          disabled={blocked}
          onClick={onCheckout}
        >
          {t('ecommStore.cart.checkout')}
        </DuncitButton>
      ) : (
        <LocationNeeded />
      )}
    </Stack>
  );
}

interface CartSummaryProps {
  cart: StoreCart;
  /** The page already says delivery is free, so the panel does not repeat it. */
  freeDeliveryTold?: boolean;
}

/** The /cart page's panel: the sums, then the checkout. */
export function CartSummary({ cart, freeDeliveryTold }: Readonly<CartSummaryProps>) {
  return (
    <Stack spacing={1.75}>
      <CartSums cart={cart} freeDeliveryTold={freeDeliveryTold} />
      <Divider />
      <CartCheckout cart={cart} />
    </Stack>
  );
}
