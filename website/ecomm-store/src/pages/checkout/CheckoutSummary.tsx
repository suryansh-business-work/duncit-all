import { Stack, Typography } from '@mui/material';
import { Loader } from '@duncit/ui';

import { CartSetBox } from '../../components/cart/CartSetBox';
import { splitCart } from '../../components/cart/cartSets';
import { SummaryPanel, SummaryRow } from '../../components/SummaryPanel';
import type { StoreCart } from '../../graphql/cart';
import { useMoney } from '../../lib/money';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { CheckoutItem } from './CheckoutItem';
import { QuoteSummary } from './payment-step/QuoteSummary';
import type { CheckoutQuoteState } from './useCheckoutQuote';

/** What is being bought and what it comes to: the cart's own figures until an address prices the order, then the live quote. */
export function CheckoutSummary({ cart, quoteState }: Readonly<{ cart: StoreCart; quoteState: CheckoutQuoteState }>) {
  const { t } = useStoreT();
  const money = useMoney();
  const { quote, loading } = quoteState;
  const { sets, loose } = splitCart(quote?.lines ?? cart.lines, cart.sets);
  return (
    <SummaryPanel
      title={t('ecommStore.checkout.summary')}
      above={
        <Stack component="ul" sx={{ listStyle: 'none', p: 0, m: 0, gap: '16px', '& > li + li': { borderTop: 1, borderColor: T.border, pt: '16px' } }}>
          {sets.map(({ set, rows }) => (
            <li key={set.combo_id}>
              <CartSetBox set={set} saving={cart.combos.find((c) => c.combo_id === set.combo_id)?.saving ?? 0}>
                <Stack component="ul" sx={{ listStyle: 'none', p: '14px', m: 0, gap: '16px' }}>
                  {rows.map((row) => (
                    <CheckoutItem key={`${row.line.product_id}:${row.line.variant_id}`} {...row} />
                  ))}
                </Stack>
              </CartSetBox>
            </li>
          ))}
          {loose.map((line) => (
            <CheckoutItem key={`${line.product_id}:${line.variant_id}`} line={line} own={0} elsewhere={0} />
          ))}
        </Stack>
      }
    >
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
