import { Link as RouterLink } from 'react-router';
import { Stack, Typography } from '@mui/material';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import { DuncitButton } from '@duncit/buttons';
import { deliveryEstimate, groupLinesByBrand } from '@duncit/utils';
import { useDateFormat } from '../../utils/dateFormat';
import { useTranslation } from '../../i18n/useTranslation';
import BrandOrderStatusChip from '../brand-orders-page/BrandOrderStatusChip';
import type { CheckoutShipment } from '../orders-history-page/checkout.queries';

/**
 * Another shipment of the same checkout: who sold it, what is in it, its status
 * and when it arrived (or the courier's estimate), linking to its own page.
 * Native twin: components/order-detail/CheckoutShipmentRow.
 */
export default function CheckoutShipmentRow({ shipment }: Readonly<{ shipment: CheckoutShipment }>) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const estimate = deliveryEstimate(shipment);
  return (
    <Stack spacing={0.25} data-testid={`checkout-shipment-${shipment.id}`} sx={{ alignItems: 'flex-start' }}>
      {groupLinesByBrand(shipment.line_items).map((group) => (
        <Typography key={group.key} variant="body2">
          {group.seller && <strong>{`${t(group.seller.key, { vars: group.seller.vars })} · `}</strong>}
          {group.lines.map((line) => `${line.name} × ${line.qty}`).join(', ')}
        </Typography>
      ))}
      <BrandOrderStatusChip status={shipment.fulfilment_status} testId={`checkout-shipment-status-${shipment.id}`} />
      {shipment.delivered_at && (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('mweb.ordersHistory.deliveredOn', { vars: { date: formatDate(shipment.delivered_at) } })}
        </Typography>
      )}
      {estimate && (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('mweb.podShopOrders.courierEstimate', { vars: { date: estimate } })}
        </Typography>
      )}
      <DuncitButton
        component={RouterLink}
        to={`/orders/${shipment.id}`}
        size="small"
        endIcon={<ChevronRightRoundedIcon />}
        aria-label={t('mweb.orderDetail.openOrder', { vars: { orderNo: shipment.order_no } })}
        data-testid={`checkout-shipment-view-${shipment.id}`}
      >
        {t('mweb.orderDetail.viewDetails')}
      </DuncitButton>
    </Stack>
  );
}
