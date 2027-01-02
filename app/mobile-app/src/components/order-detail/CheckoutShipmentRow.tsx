import { MaterialIcons } from '@expo/vector-icons';
import { Text, YStack } from 'tamagui';
import { deliveryEstimate, groupLinesByBrand } from '@duncit/utils';

import { OrderStatusChip } from '@/components/brand-orders/BrandOrderRow';
import { DuncitButton } from '@/components/DuncitButton';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { CheckoutShipment } from '@/utils/product-orders';

interface Props {
  shipment: CheckoutShipment;
  onOpen: () => void;
}

/**
 * Another shipment of the same checkout: who sold it, what is in it, its status
 * and when it arrived (or the courier's estimate), opening its own screen.
 * mWeb twin: pages/order-detail-page/CheckoutShipmentRow.
 */
export function CheckoutShipmentRow({ shipment, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const { primary } = useThemeColors();
  const estimate = deliveryEstimate(shipment);
  return (
    <YStack gap={4} alignItems="flex-start" testID={`checkout-shipment-${shipment.id}`}>
      {groupLinesByBrand(shipment.line_items).map((group) => (
        <Text key={group.key} fontSize={13} color="$color">
          {group.seller ? (
            <Text fontSize={13} fontWeight="700" color="$color">
              {`${t(group.seller.key, { vars: group.seller.vars })} · `}
            </Text>
          ) : null}
          {group.lines.map((line) => `${line.name} × ${line.qty}`).join(', ')}
        </Text>
      ))}
      <OrderStatusChip
        status={shipment.fulfilment_status}
        testID={`checkout-shipment-status-${shipment.id}`}
      />
      {shipment.delivered_at ? (
        <Text fontSize={12} color="$muted">
          {t('mweb.ordersHistory.deliveredOn', {
            vars: { date: formatDate(shipment.delivered_at) },
          })}
        </Text>
      ) : null}
      {estimate ? (
        <Text fontSize={12} color="$muted">
          {t('mweb.podShopOrders.courierEstimate', { vars: { date: estimate } })}
        </Text>
      ) : null}
      <DuncitButton
        label={t('mweb.orderDetail.viewDetails')}
        variant="ghost"
        size="sm"
        iconAfter={<MaterialIcons name="chevron-right" size={18} color={primary} />}
        accessibilityLabel={t('mweb.orderDetail.openOrder', {
          vars: { orderNo: shipment.order_no },
        })}
        testID={`checkout-shipment-view-${shipment.id}`}
        onPress={onOpen}
      />
    </YStack>
  );
}
