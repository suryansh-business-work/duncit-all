import { Card, Divider, Stack, Typography } from '@mui/material';
import type { Checkout } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import PodProductOrderItem from '../pod-history-page/PodProductOrderItem';
import type { ProductOrder } from '../pod-history-page/productOrders';
import CheckoutPaymentSummary from './CheckoutPaymentSummary';
import type { CheckoutPayment } from './checkout.queries';
import OrderCardHeader from './OrderCardHeader';
import OrderReturnsSection from './OrderReturnsSection';
import type { PodShopReturn } from './podShopReturns.queries';

const NO_RETURNS: readonly PodShopReturn[] = [];

interface Props {
  checkout: Checkout<ProductOrder>;
  payment: CheckoutPayment | undefined;
  paymentLoading: boolean;
  paymentFailed: boolean;
  onRetryPayment: () => void;
  returnsByOrder: ReadonlyMap<string, readonly PodShopReturn[]>;
  onReturn: (order: ProductOrder) => void;
  onCancelReturn: (target: PodShopReturn) => void;
}

/**
 * One checkout on My Orders: its payment, then each shipment it split into with
 * its own status, delivery date, tracking and returns. Native twin:
 * components/orders-history/CheckoutCard.
 */
export default function CheckoutCard(props: Readonly<Props>) {
  const { checkout, returnsByOrder } = props;
  const { t } = useTranslation();
  const count = checkout.orders.length;
  return (
    <Card sx={{ p: 2 }} data-testid={`orders-history-checkout-${checkout.key}`}>
      <Stack spacing={1.5} divider={<Divider flexItem />}>
        <CheckoutPaymentSummary
          orders={checkout.orders}
          returns={checkout.orders.flatMap((order) => returnsByOrder.get(order.id) ?? NO_RETURNS)}
          payment={props.payment}
          loading={props.paymentLoading}
          failed={props.paymentFailed}
          onRetry={props.onRetryPayment}
          withInvoice
        />
        {checkout.orders.map((order, index) => (
          <Stack key={order.id} spacing={1} data-testid={`orders-history-order-${order.id}`}>
            {count > 1 && (
              <Typography variant="body2" component="h2" sx={{ fontWeight: 700 }}>
                {t('mweb.podShopOrders.partOf', { vars: { index: String(index + 1), count: String(count) } })}
              </Typography>
            )}
            {order.pod?.pod_title && (
              <Typography variant="caption" noWrap sx={{ color: 'text.secondary', fontWeight: 600 }}>
                {order.pod.pod_title}
              </Typography>
            )}
            <OrderCardHeader order={order} />
            <PodProductOrderItem order={order} />
            <OrderReturnsSection
              order={order}
              returns={returnsByOrder.get(order.id) ?? NO_RETURNS}
              onReturn={props.onReturn}
              onCancelReturn={props.onCancelReturn}
            />
          </Stack>
        ))}
      </Stack>
    </Card>
  );
}
