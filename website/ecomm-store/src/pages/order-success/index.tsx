import { Link as RouterLink, useSearchParams } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { Loader } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';

import { useCart } from '../../app/providers/CartProvider';
import { useStoreSettings } from '../../app/providers/StoreSettingsProvider';
import { FactRow } from '../../components/FactRow';
import { SummaryPanel, WITH_SUMMARY_SX } from '../../components/SummaryPanel';
import { ORDER_CONFIRMATION, type StoreOrder, type StoreOrderConfirmation } from '../../graphql/orders';
import { formatStoreMoney } from '../../lib/money';
import { paths } from '../../lib/paths';
import { usePageSeo } from '../../lib/usePageSeo';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { PAYMENT_KEYS } from '../order-detail/orderLabels';
import { MoneyBreakdown, OrderItems } from '../order-detail/OrderParts';

const HEADLINE_KEYS: Record<StoreOrderConfirmation['status'], string> = {
  PAID: 'ecommStore.success.placed',
  COD_CONFIRMED: 'ecommStore.success.placed',
  PENDING_PAYMENT: 'ecommStore.success.pending',
  FAILED: 'ecommStore.success.failed',
};

/** Where to go next: follow the order (a guest's link also carries the key), or carry on shopping. */
function NextSteps({ result }: Readonly<{ result: StoreOrderConfirmation }>) {
  const { t } = useStoreT();
  const guest = Boolean(result.access_key);
  return (
    <Box sx={{ mt: '24px' }}>
      <Stack direction="row" useFlexGap sx={{ gap: '12px', flexWrap: 'wrap' }}>
        {result.orders.map((order) => (
          <DuncitButton key={order.id} component={RouterLink} to={guest ? paths.guestOrder(order.order_no, result.access_key) : paths.order(order.order_no)} variant="contained" size="large">
            {t('ecommStore.success.track', { vars: { orderNo: order.order_no } })}
          </DuncitButton>
        ))}
        <DuncitButton component={RouterLink} to={paths.shop} variant="outlined" size="large">
          {t('ecommStore.success.continue')}
        </DuncitButton>
      </Stack>
      {guest && result.orders.length > 0 ? <Typography sx={{ mt: '14px', color: T.muted }}>{t('ecommStore.success.keepLink')}</Typography> : null}
    </Box>
  );
}

/** Where it is going and until when it can come back, one row each. */
function WhatNext({ order }: Readonly<{ order: StoreOrder }>) {
  const { t } = useStoreT();
  const { returns_enabled: returns, return_window_days: days } = useStoreSettings();
  const a = order.shipping_address;
  return (
    <Box component="dl" sx={{ m: 0, mt: { xs: '36px', md: '56px' } }}>
      {a ? <FactRow name={t('ecommStore.checkout.addressTitle')} text={[a.name, a.line1, a.line2, a.landmark, a.city, a.state, a.pincode].filter(Boolean).join(', ')} /> : null}
      {a?.phone ? <FactRow name={t('ecommStore.success.updates')} text={t('ecommStore.success.updatesTo', { vars: { phone: a.phone } })} /> : null}
      {returns && days > 0 ? <FactRow name={t('ecommStore.success.changedMind')} text={t('ecommStore.success.returnDays', { vars: { days } })} /> : null}
    </Box>
  );
}

/** /order/success: what was ordered, how it was paid, and where to follow it. */
export function OrderSuccessPage() {
  const { t } = useStoreT();
  const [params] = useSearchParams();
  const { cartToken } = useCart();
  const paymentDocId = params.get('payment') ?? '';
  const key = params.get('key') ?? undefined;
  usePageSeo(t('ecommStore.success.title'));
  const { data, loading, error } = useQuery(ORDER_CONFIRMATION, {
    variables: { payment_doc_id: paymentDocId, cart_token: cartToken, access_key: key },
    skip: !paymentDocId,
  });
  const result = data?.storeOrderConfirmation;
  if (loading && !result) return <Loader label={t('ecommStore.common.loading')} />;
  if (error || !result) return <Alert severity="error">{parseApiError(error, t('ecommStore.success.notFound'))}</Alert>;
  const first = result.orders[0];
  const total = formatStoreMoney(result.total, result.currency_symbol);
  return (
    <Box sx={{ ...WITH_SUMMARY_SX, pt: { xs: '26px', md: '52px' } }}>
      <Box>
        <Typography variant="h1" sx={{ fontSize: { xs: '2.625rem', md: '4rem' }, maxWidth: '9em' }}>
          {t(HEADLINE_KEYS[result.status])}
        </Typography>
        <Typography sx={{ mt: '18px', color: T.muted, fontSize: { xs: '1.0625rem', md: '1.1875rem' }, maxWidth: '32em' }}>{t('ecommStore.success.total', { vars: { total } })}</Typography>
        <NextSteps result={result} />
        {first && result.status !== 'FAILED' ? <WhatNext order={first} /> : null}
      </Box>
      <Stack sx={{ gap: '24px' }}>
        {result.orders.map((order) => (
          <SummaryPanel key={order.id} title={t('ecommStore.order.number', { vars: { orderNo: order.order_no } })}>
            <Stack sx={{ gap: '20px' }}>
              <Typography color="text.secondary">{t(PAYMENT_KEYS[order.payment_state])}</Typography>
              <OrderItems order={order} />
              <MoneyBreakdown order={order} />
            </Stack>
          </SummaryPanel>
        ))}
      </Stack>
    </Box>
  );
}
