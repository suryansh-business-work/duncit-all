import { useNavigate } from 'react-router';
import { Typography } from '@mui/material';
import { formatMoney } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import DeskCard from '../brand-studio-shared/DeskCard';
import BrandOrderStatusChip from './BrandOrderStatusChip';
import type { BrandOrderRow } from './queries';

/** One order on the Brand Orders list: number, buyer, items, total, status and
 * AWB. Tapping it opens the order. Native twin: components/brand-orders/BrandOrderRow. */
export default function BrandOrderCard({ order }: Readonly<{ order: BrandOrderRow }>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const items = order.line_items.reduce((sum, line) => sum + line.qty, 0);
  const awb = order.shiprocket.awb;
  return (
    <DeskCard
      testId={`brand-order-${order.id}`}
      label={t('mweb.brandOrders.openOrder', { vars: { no: order.order_no } })}
      onOpen={() => navigate(`/products/orders/${order.id}`)}
      title={t('mweb.brandOrders.orderNo', { vars: { no: order.order_no } })}
      trailing={<Typography sx={{ fontWeight: 700 }}>{formatMoney(order.total, { symbol: order.currency_symbol })}</Typography>}
      footer={{
        chip: <BrandOrderStatusChip status={order.fulfilment_status} testId={`brand-order-status-${order.id}`} />,
        meta: (
          <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid={`brand-order-awb-${order.id}`}>
            {awb ? t('mweb.brandOrders.awb', { vars: { awb } }) : t('mweb.brandOrders.noAwb')}
          </Typography>
        ),
      }}
    >
      <Typography noWrap variant="body2" sx={{ color: 'text.secondary' }}>
        {order.buyer_name}
        {' · '}
        {t('mweb.brandOrders.itemsCount', { count: items, vars: { count: items } })}
      </Typography>
    </DeskCard>
  );
}
