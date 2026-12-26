import { Alert, Box, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';

import { useCart } from '../../app/providers/CartProvider';
import { FactRow } from '../../components/FactRow';
import type { StoreCheckoutQuote } from '../../graphql/cart';
import { useMoney } from '../../lib/money';
import { useStoreT } from '../../i18n';
import { addressLine, contactLine } from './stepLines';
import type { CheckoutControls } from './useCheckoutState';
import { usePlaceOrder } from './usePlaceOrder';

/** Step 4: who, where and how once more, then Place order; the goods and the total stand in the panel beside it. */
export function ReviewStep({ controls, quote }: Readonly<{ controls: CheckoutControls; quote: StoreCheckoutQuote }>) {
  const { t } = useStoreT();
  const money = useMoney();
  const { cart } = useCart();
  const { contact, address, method } = controls.state;
  const { place, busy, error } = usePlaceOrder(controls, cart?.coupon_code ?? '', quote.coins_redeemed);
  const methodLabel = method === 'COD' ? t('ecommStore.payment.cod') : t('ecommStore.payment.online');
  return (
    <Stack spacing={2}>
      <Box component="dl" sx={{ m: 0 }}>
        <FactRow name={t('ecommStore.checkout.contactTitle')} text={contactLine(contact)} />
        <FactRow name={t('ecommStore.checkout.addressTitle')} text={addressLine(address)} />
        <FactRow name={t('ecommStore.payment.title')} text={methodLabel} />
      </Box>
      <Stack aria-live="assertive">{error ? <Alert severity="error">{error}</Alert> : null}</Stack>
      <DuncitButton variant="contained" size="large" fullWidth loading={busy} onClick={place}>
        {t('ecommStore.checkout.place', { vars: { total: money(quote.total) } })}
      </DuncitButton>
    </Stack>
  );
}
