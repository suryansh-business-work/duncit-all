import { Stack, Typography } from '@mui/material';
import { Loader } from '@duncit/ui';

import { OrderedItem } from '../../components/OrderedItem';
import { SummaryPanel, SummaryRow } from '../../components/SummaryPanel';
import type { StoreCart } from '../../graphql/cart';
import { useMoney } from '../../lib/money';
import { useStoreT } from '../../i18n';
import { QuoteSummary } from './payment-step/QuoteSummary';
import type { CheckoutQuoteState } from './useCheckoutQuote';

/** What is being bought and what it comes to: the cart's own figures until an address prices the order, then the live quote. */
export function CheckoutSummary({ cart, quoteState }: Readonly<{ cart: StoreCart; quoteState: CheckoutQuoteState }>) {
  const { t } = useStoreT();
  const money = useMoney();
  const { quote, loading } = quoteState;
  const lines = quote?.lines ?? cart.lines;
  return (
    <SummaryPanel title={t('ecommStore.checkout.summary')}>
      <Stack component="ul" sx={{ listStyle: 'none', p: 0, m: 0, mb: '20px', gap: '20px' }}>
        {lines.map((line) => (
          <OrderedItem
            key={`${line.product_id}:${line.variant_id}`}
            name={line.name || t('ecommStore.cart.unnamed')}
            detail={[line.variant_label, t('ecommStore.order.qty', { vars: { qty: line.quantity } })].filter(Boolean).join(', ')}
            image={line.image_url}
            total={money(line.line_total)}
          />
        ))}
      </Stack>
      {loading ? <Loader variant="inline" label={t('ecommStore.checkout.pricing')} showLabel /> : null}
      {quote ? (
        <QuoteSummary quote={quote} />
      ) : (
        <Stack sx={{ gap: '12px' }}>
          <SummaryRow label={t('ecommStore.cart.itemsTotal')} value={money(cart.items_total)} />
          <Typography color="text.secondary" sx={{ fontSize: '0.9375rem' }}>
            {t('ecommStore.cart.shippingAtCheckout')}
          </Typography>
        </Stack>
      )}
      <Typography color="text.secondary" sx={{ mt: '14px', fontSize: '0.9375rem' }}>
        {t('ecommStore.checkout.checkOnce')}
      </Typography>
    </SummaryPanel>
  );
}
