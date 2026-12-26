import { Box } from '@mui/material';

import { useCart } from '../../app/providers/CartProvider';
import { CartLines } from '../../components/cart/CartContents';
import { CartSummary } from '../../components/cart/CartSummary';
import { hasFreeDelivery } from '../../components/cart/freeDelivery';
import { SummaryPanel, WITH_SUMMARY_SX } from '../../components/SummaryPanel';
import { usePageSeo } from '../../lib/usePageSeo';
import { useStoreT } from '../../i18n';
import { ShelfHeading } from '../shelf/ShelfHeading';

/** /cart: the lines on the left, totals and checkout in the panel beside them (below on a phone). */
export function CartPage() {
  const { t } = useStoreT();
  const { cart } = useCart();
  usePageSeo(t('ecommStore.cart.title'));
  const hasLines = (cart?.lines.length ?? 0) > 0;
  const freeDelivery = cart && hasLines && hasFreeDelivery(cart);
  return (
    <Box>
      <ShelfHeading title={t('ecommStore.cart.title')} description={freeDelivery ? t('ecommStore.cart.freeShippingReached') : undefined} homeCrumb={false} />
      <Box sx={{ ...(hasLines ? WITH_SUMMARY_SX : {}), pt: { xs: '24px', md: '36px' } }}>
        <CartLines roomy />
        {cart && hasLines ? (
          <SummaryPanel title={t('ecommStore.checkout.summary')}>
            <CartSummary cart={cart} freeDeliveryTold />
          </SummaryPanel>
        ) : null}
      </Box>
    </Box>
  );
}
