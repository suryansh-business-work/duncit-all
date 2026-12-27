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
import { CouponForm } from './coupon-form';
import { FreeShippingBar } from './FreeShippingBar';
import { hasFreeDelivery } from './freeDelivery';

interface CartSummaryProps {
  cart: StoreCart;
  onCheckout?: () => void;
  /** The page already says delivery is free, so the panel does not repeat it. */
  freeDeliveryTold?: boolean;
}

/** Totals, savings, the coupon, free-delivery progress and the checkout button. */
export function CartSummary({ cart, onCheckout, freeDeliveryTold = false }: Readonly<CartSummaryProps>) {
  const { t } = useStoreT();
  const money = useMoney();
  const [pincode] = usePincode();
  const belowMinimum = cart.min_order_value > 0 && cart.items_total < cart.min_order_value;
  const blocked = belowMinimum || cart.has_issues || cart.item_count === 0;
  const payable = Math.max(0, cart.items_total - cart.coupon_discount);
  const freeDelivery = hasFreeDelivery(cart);
  return (
    <Stack spacing={1.75}>
      {freeDelivery && freeDeliveryTold ? null : <FreeShippingBar cart={cart} />}
      <CouponForm cart={cart} />
      <SummaryRow label={t('ecommStore.cart.itemsTotal')} value={money(cart.items_total)} />
      {cart.savings > 0 ? (
        <SummaryRow label={t('ecommStore.cart.savings')} value={money(cart.savings)} />
      ) : null}
      {cart.coupon_discount > 0 ? (
        <SummaryRow label={t('ecommStore.cart.couponDiscount')} value={`-${money(cart.coupon_discount)}`} />
      ) : null}
      {freeDelivery ? <SummaryRow label={t('ecommStore.quote.shipping')} value={t('ecommStore.quote.free')} /> : null}
      <Divider />
      <SummaryRow label={t('ecommStore.cart.subtotal')} value={money(payable)} strong />
      {freeDelivery ? null : (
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
