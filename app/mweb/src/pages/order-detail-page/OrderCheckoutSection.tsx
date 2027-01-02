import { useQuery } from '@apollo/client/react';
import { Alert, Divider, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { otherCheckoutOrders } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import CheckoutPaymentSummary from '../orders-history-page/CheckoutPaymentSummary';
import { MY_CHECKOUT_PAYMENT, MY_CHECKOUT_SHIPMENTS } from '../orders-history-page/checkout.queries';
import type { PodShopReturn } from '../orders-history-page/podShopReturns.queries';
import CheckoutShipmentRow from './CheckoutShipmentRow';
import type { OrderDetail } from './queries';

interface Props {
  order: OrderDetail;
  returns: readonly PodShopReturn[];
}

/**
 * The checkout an order belongs to: what was paid for it, and the other
 * shipments it split into, each with its own status and delivery date.
 * Native twin: components/order-detail/OrderCheckoutSection.
 */
export default function OrderCheckoutSection({ order, returns }: Readonly<Props>) {
  const { t } = useTranslation();
  const payment = useQuery(MY_CHECKOUT_PAYMENT, {
    variables: { id: order.payment_id },
    fetchPolicy: 'cache-and-network',
  });
  const shipments = useQuery(MY_CHECKOUT_SHIPMENTS, { fetchPolicy: 'no-cache' });
  const others = otherCheckoutOrders(shipments.data?.myProductOrders ?? [], order);
  // A failed reload lands in each query's `error`, rendered here.
  const retry = () => {
    Promise.all([payment.refetch(), shipments.refetch()]).catch(() => undefined);
  };

  return (
    <Stack spacing={1.5} divider={<Divider flexItem />} data-testid="order-checkout">
      <CheckoutPaymentSummary
        orders={[order, ...others]}
        returns={returns}
        payment={payment.data?.myPayment}
        loading={payment.loading}
        failed={!!payment.error}
        onRetry={retry}
      />
      {shipments.error && (
        <Alert
          severity="warning"
          data-testid="order-shipments-error"
          action={
            <DuncitButton color="inherit" size="small" data-testid="order-shipments-retry" onClick={retry}>
              {t('mweb.ordersHistory.retry')}
            </DuncitButton>
          }
        >
          {t('mweb.ordersHistory.loadFailed')}
        </Alert>
      )}
      {others.length > 0 && (
        <Stack spacing={1} data-testid="order-other-shipments">
          <Typography variant="subtitle2" component="h2" sx={{ fontWeight: 700 }}>
            {t('mweb.podShopOrders.alsoInCheckout')}
          </Typography>
          {others.map((other) => (
            <CheckoutShipmentRow key={other.id} shipment={other} />
          ))}
        </Stack>
      )}
    </Stack>
  );
}
