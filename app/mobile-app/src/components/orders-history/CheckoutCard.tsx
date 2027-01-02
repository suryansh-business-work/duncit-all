import { Text, YStack } from 'tamagui';
import type { Checkout } from '@duncit/utils';

import { PodProductOrderItem } from '@/components/pod-history';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useTranslation } from '@/hooks/useTranslation';
import type { CheckoutPayment, HistoryOrder, PodShopReturn } from '@/utils/product-orders';
import { CheckoutPaymentSummary } from './CheckoutPaymentSummary';
import { OrderCardHeader } from './OrderCardHeader';
import { OrderReturnsSection } from './OrderReturnsSection';

const NO_RETURNS: readonly PodShopReturn[] = [];

interface Props {
  checkout: Checkout<HistoryOrder>;
  payment: CheckoutPayment | undefined;
  paymentLoading: boolean;
  paymentFailed: boolean;
  onRetryPayment: () => void;
  returnsByOrder: ReadonlyMap<string, readonly PodShopReturn[]>;
  onOpen: (orderId: string) => void;
  onReturn: (order: HistoryOrder) => void;
  onCancelReturn: (target: PodShopReturn) => void;
}

/**
 * One checkout on My Orders: its payment, then each shipment it split into with
 * its own status, delivery date, tracking and returns. mWeb twin:
 * pages/orders-history-page/CheckoutCard (rule 27).
 */
export function CheckoutCard(props: Readonly<Props>) {
  const { checkout, returnsByOrder } = props;
  const { t } = useTranslation();
  const count = checkout.orders.length;
  return (
    <SurfaceCard gap={12} testID={`orders-history-checkout-${checkout.key}`}>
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
        <YStack key={order.id} gap={8} testID={`orders-history-order-${order.id}`}>
          <YStack height={1} backgroundColor="$borderColor" />
          {count > 1 ? (
            <Text role="heading" fontSize={13} fontWeight="700" color="$color">
              {t('mweb.podShopOrders.partOf', {
                vars: { index: String(index + 1), count: String(count) },
              })}
            </Text>
          ) : null}
          {order.pod?.pod_title ? (
            <Text fontSize={12} fontWeight="600" color="$muted" numberOfLines={1}>
              {order.pod.pod_title}
            </Text>
          ) : null}
          <OrderCardHeader order={order} onOpen={() => props.onOpen(order.id)} />
          <PodProductOrderItem order={order} />
          <OrderReturnsSection
            order={order}
            returns={returnsByOrder.get(order.id) ?? NO_RETURNS}
            onReturn={props.onReturn}
            onCancelReturn={props.onCancelReturn}
          />
        </YStack>
      ))}
    </SurfaceCard>
  );
}
