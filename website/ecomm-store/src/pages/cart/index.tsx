import { Box, Stack } from '@mui/material';

import { useCart } from '../../app/providers/CartProvider';
import { CartLines } from '../../components/cart/CartContents';
import { CartSuggestions } from '../../components/cart/CartSuggestions';
import { CartSummary } from '../../components/cart/CartSummary';
import { CouponForm } from '../../components/cart/coupon-form';
import { FreeShippingBar } from '../../components/cart/FreeShippingBar';
import { CARD_SX, SummaryPanel, WITH_SUMMARY_SX } from '../../components/SummaryPanel';
import { usePageSeo } from '../../lib/usePageSeo';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { ShelfHeading } from '../shelf/ShelfHeading';

/** /cart: free delivery, the lines and the coupon on the left, the bill and checkout beside them (below on a phone). */
export function CartPage() {
  const { t } = useStoreT();
  const { cart } = useCart();
  usePageSeo(t('ecommStore.cart.title'));
  const held = cart && cart.lines.length > 0 ? cart : null;
  return (
    <Box>
      <ShelfHeading title={t('ecommStore.cart.title')} homeCrumb={false} />
      <Box sx={{ ...(held ? WITH_SUMMARY_SX : {}), pt: { xs: '24px', md: '32px' } }}>
        {held ? (
          <Stack sx={{ gap: '16px', minWidth: 0 }}>
            {held.free_shipping_above > 0 ? (
              <Box sx={{ bgcolor: T.brandTint, borderRadius: `${T.radius.card}px`, p: '16px' }}>
                <FreeShippingBar cart={held} />
              </Box>
            ) : null}
            <Box sx={{ ...CARD_SX, px: { xs: '12px', md: '24px' }, py: '12px' }}>
              <CartLines roomy />
            </Box>
            <Box sx={{ ...CARD_SX, p: '14px' }}>
              <CouponForm cart={held} />
            </Box>
            <CartSuggestions lines={held.lines} />
          </Stack>
        ) : (
          <CartLines roomy />
        )}
        {held ? (
          <SummaryPanel title={t('ecommStore.checkout.summary')}>
            <CartSummary cart={held} />
          </SummaryPanel>
        ) : null}
      </Box>
    </Box>
  );
}
