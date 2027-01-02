import { Text } from 'tamagui';
import { formatMoney, FULFILMENT_TONE, statusLabel, type FulfilmentStatus } from '@duncit/utils';

import { DeskRow } from '@/components/brand-studio/DeskRow';
import { useTranslation } from '@/hooks/useTranslation';
import type { BrandOrderRow as Row } from '@/hooks/useBrandOrders';
import { ToneChip } from './ToneChip';

/** An order's status chip — a status this app does not know yet reads neutral, never blank. */
export function OrderStatusChip({ status, testID }: Readonly<{ status: string; testID?: string }>) {
  const { t } = useTranslation();
  const tone = FULFILMENT_TONE[status as FulfilmentStatus] ?? 'neutral';
  return <ToneChip label={statusLabel(status, t)} tone={tone} testID={testID} />;
}

/** One order on Brand Orders: number, buyer, items, total, status and AWB.
 * Pressing it opens the order. RN twin of mWeb's BrandOrderCard. */
export function BrandOrderRow({ order, onOpen }: Readonly<{ order: Row; onOpen: () => void }>) {
  const { t } = useTranslation();
  const items = order.line_items.reduce((sum, line) => sum + line.qty, 0);
  const awb = order.shiprocket.awb;
  return (
    <DeskRow
      testID={`brand-order-${order.id}`}
      label={t('mweb.brandOrders.openOrder', { vars: { no: order.order_no } })}
      onOpen={onOpen}
      title={t('mweb.brandOrders.orderNo', { vars: { no: order.order_no } })}
      trailing={
        <Text fontSize={14} fontWeight="700" color="$color">
          {formatMoney(order.total, { symbol: order.currency_symbol })}
        </Text>
      }
      footer={{
        chip: (
          <OrderStatusChip
            status={order.fulfilment_status}
            testID={`brand-order-status-${order.id}`}
          />
        ),
        meta: (
          <Text fontSize={12} color="$muted" testID={`brand-order-awb-${order.id}`}>
            {awb ? t('mweb.brandOrders.awb', { vars: { awb } }) : t('mweb.brandOrders.noAwb')}
          </Text>
        ),
      }}
    >
      <Text fontSize={13} color="$muted" numberOfLines={1}>
        {order.buyer_name} ·{' '}
        {t('mweb.brandOrders.itemsCount', { count: items, vars: { count: items } })}
      </Text>
    </DeskRow>
  );
}
