import { useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, CircularProgress, Stack } from '@mui/material';
import LocalShippingOutlinedIcon from '@mui/icons-material/LocalShippingOutlined';
import { DuncitButton } from '@duncit/buttons';
import { parseApiError, groupOrdersByCheckout, groupReturnsByOrder } from '@duncit/utils';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import { useTranslation } from '../i18n/useTranslation';
import { MY_PRODUCT_ORDERS, type ProductOrder } from './pod-history-page/productOrders';
import CancelReturnDialog from './orders-history-page/CancelReturnDialog';
import CheckoutCard from './orders-history-page/CheckoutCard';
import { MY_CHECKOUT_PAYMENTS } from './orders-history-page/checkout.queries';
import PodShopReturnDialog from './orders-history-page/PodShopReturnDialog';
import {
  MY_POD_SHOP_RETURNS,
  type MyPodShopReturnsData,
  type PodShopReturn,
} from './orders-history-page/podShopReturns.queries';
import { RISE_CHILDREN_SX } from '../components/motion/riseChildren';

/** My Orders — every Pod Shop order the buyer has placed across all pods
 * (newest first), one card per checkout: its payment, then each shipment with
 * its date and total, the way into its detail page (/orders/:orderId),
 * fulfilment tracking, cancellation/refund state and returns.
 * Native twin: OrdersHistoryScreen. */
export default function OrdersHistoryPage() {
  const { t } = useTranslation();
  const orders = useQuery<{ myProductOrders: ProductOrder[] }>(MY_PRODUCT_ORDERS, {
    fetchPolicy: 'cache-and-network',
  });
  const returns = useQuery<MyPodShopReturnsData>(MY_POD_SHOP_RETURNS, { fetchPolicy: 'cache-and-network' });
  const payments = useQuery(MY_CHECKOUT_PAYMENTS, { fetchPolicy: 'cache-and-network' });
  const [returnOrder, setReturnOrder] = useState<ProductOrder | null>(null);
  const [cancelTarget, setCancelTarget] = useState<PodShopReturn | null>(null);
  const list = orders.data?.myProductOrders ?? [];
  const byOrder = useMemo(() => groupReturnsByOrder(returns.data?.myPodShopReturns ?? []), [returns.data]);
  const paymentById = useMemo(
    () => new Map((payments.data?.myPayments ?? []).map((payment) => [payment.id, payment])),
    [payments.data],
  );

  // A return changes what is still returnable and refunded, so every list reloads together.
  // A failed reload lands in each query's `error`, which the page renders.
  const reload = () => {
    Promise.all([orders.refetch(), returns.refetch(), payments.refetch()]).catch(() => undefined);
  };

  if (orders.loading && list.length === 0)
    return (
      <Stack data-testid="orders-loading" sx={{ alignItems: 'center', p: 6 }}>
        <CircularProgress aria-label={t('mweb.a11y.loading')} />
      </Stack>
    );
  if (orders.error && list.length === 0)
    return (
      <Alert
        severity="error"
        data-testid="orders-error"
        action={
          <DuncitButton color="inherit" size="small" data-testid="orders-retry" onClick={reload}>
            {t('mweb.ordersHistory.retry')}
          </DuncitButton>
        }
      >
        {parseApiError(orders.error, t('mweb.ordersHistory.loadFailed'))}
      </Alert>
    );

  return (
    <Stack spacing={2} sx={{ py: 0.5, ...RISE_CHILDREN_SX }} data-testid="orders-history-screen">
      <PageHeader testId="orders-history-header" title={t('mweb.ordersHistory.myProductOrders')} />
      {returns.error && (
        <Alert
          severity="warning"
          data-testid="orders-returns-error"
          action={
            <DuncitButton color="inherit" size="small" data-testid="orders-returns-retry" onClick={reload}>
              {t('mweb.ordersHistory.retry')}
            </DuncitButton>
          }
        >
          {t('mweb.podShopReturns.loadFailed')}
        </Alert>
      )}
      {list.length === 0 ? (
        <EmptyState
          testId="orders-empty"
          icon={<LocalShippingOutlinedIcon />}
          title={t('mweb.ordersHistory.empty')}
        />
      ) : (
        groupOrdersByCheckout(list).map((checkout) => (
          <CheckoutCard
            key={checkout.key}
            checkout={checkout}
            payment={paymentById.get(checkout.paymentId)}
            paymentLoading={payments.loading}
            paymentFailed={!!payments.error}
            onRetryPayment={reload}
            returnsByOrder={byOrder}
            onReturn={setReturnOrder}
            onCancelReturn={setCancelTarget}
          />
        ))
      )}
      <PodShopReturnDialog order={returnOrder} onClose={() => setReturnOrder(null)} onRequested={reload} />
      <CancelReturnDialog target={cancelTarget} onClose={() => setCancelTarget(null)} onCancelled={reload} />
    </Stack>
  );
}
