import { Text, YStack } from 'tamagui';
import { otherCheckoutOrders } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { CheckoutPaymentSummary } from '@/components/orders-history/CheckoutPaymentSummary';
import type { OrderDetail } from '@/hooks/useOrderDetail';
import { useOrderCheckout } from '@/hooks/useOrderCheckout';
import { useTranslation } from '@/hooks/useTranslation';
import type { PodShopReturn } from '@/utils/product-orders';
import { CheckoutShipmentRow } from './CheckoutShipmentRow';

interface Props {
  order: OrderDetail;
  returns: readonly PodShopReturn[];
  onOpen: (orderId: string) => void;
}

/**
 * The checkout an order belongs to: what was paid for it, and the other
 * shipments it split into, each with its own status and delivery date.
 * mWeb twin: pages/order-detail-page/OrderCheckoutSection.
 */
export function OrderCheckoutSection({ order, returns, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  const desk = useOrderCheckout(order.payment_id);
  const others = otherCheckoutOrders(desk.shipments, order);
  // A failed reload lands in the hook's failure flags, rendered here.
  const retry = () => {
    desk.reload().catch(() => undefined);
  };

  return (
    <YStack gap={12} testID="order-checkout">
      <CheckoutPaymentSummary
        orders={[order, ...others]}
        returns={returns}
        payment={desk.payment}
        loading={desk.paymentLoading}
        failed={desk.paymentFailed}
        onRetry={retry}
      />
      {desk.shipmentsFailed ? (
        <YStack gap={6} alignItems="flex-start" testID="order-shipments-error">
          <Text role="alert" fontSize={13} color="$danger">
            {t('mweb.ordersHistory.loadFailed')}
          </Text>
          <DuncitButton
            label={t('mweb.ordersHistory.retry')}
            variant="outline"
            size="sm"
            testID="order-shipments-retry"
            onPress={retry}
          />
        </YStack>
      ) : null}
      {others.length > 0 ? (
        <YStack gap={10} testID="order-other-shipments">
          <Text role="heading" fontSize={14} fontWeight="700" color="$color">
            {t('mweb.podShopOrders.alsoInCheckout')}
          </Text>
          {others.map((other) => (
            <CheckoutShipmentRow key={other.id} shipment={other} onOpen={() => onOpen(other.id)} />
          ))}
        </YStack>
      ) : null}
    </YStack>
  );
}
