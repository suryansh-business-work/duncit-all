import { Avatar, Box, Paper, Stack, Typography } from '@mui/material';
import ShoppingBagOutlinedIcon from '@mui/icons-material/ShoppingBagOutlined';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { InfoRow } from '@duncit/ui';
import { formatMoney } from '@duncit/utils';
import { ITEM_ISSUE_TYPE_KEYS, type TicketOrderItem } from '../../../graphql/ecommerce';

/** What an agent needs about the reported item: the item, its brand and where the order stands. */
export default function TicketOrderItemCard({ item }: Readonly<{ item: TicketOrderItem }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const { order } = item;
  const name = item.variant_label ? `${item.name} (${item.variant_label})` : item.name;

  const rows: Array<[string, string]> = [
    [t('support.ecommerce.fieldIssue'), t(ITEM_ISSUE_TYPE_KEYS[item.issue_type])],
    [t('support.ecommerce.fieldBrand'), item.brand_name || t('support.ecommerce.duncitBrand')],
    [t('support.ecommerce.fieldOrder'), item.order_no],
    [
      t('support.ecommerce.fieldQtyPrice'),
      t('support.ecommerce.qtyPrice', {
        vars: { qty: item.qty, price: formatMoney(item.unit_cost, { symbol: item.currency_symbol }) },
      }),
    ],
  ];
  if (order) {
    rows.push(
      [t('support.ecommerce.fieldOrderStatus'), order.fulfilment_status.replaceAll('_', ' ')],
      [t('support.ecommerce.fieldOrderTotal'), formatMoney(order.total, { symbol: order.currency_symbol })],
      [t('support.ecommerce.fieldPlaced'), formatDateTime(order.placed_at)],
      [
        t('support.ecommerce.fieldDelivered'),
        order.delivered_at ? formatDateTime(order.delivered_at) : t('support.ecommerce.notDelivered'),
      ],
    );
    if (order.payment_ref) rows.push([t('support.ecommerce.fieldPaymentRef'), order.payment_ref]);
    if (order.courier_name) rows.push([t('support.ecommerce.fieldCourier'), order.courier_name]);
    if (order.awb) rows.push([t('support.ecommerce.fieldAwb'), order.awb]);
  }

  return (
    <Paper variant="outlined" sx={{ p: 2 }} data-testid="ticket-order-item">
      <Stack spacing={1.5}>
        <Typography variant="subtitle2" component="h2" sx={{ fontWeight: 700 }}>
          {t('support.ecommerce.cardTitle')}
        </Typography>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
          <Avatar alt="" variant="rounded" src={item.image_url || undefined} sx={{ width: 56, height: 56 }}>
            <ShoppingBagOutlinedIcon />
          </Avatar>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="body2" sx={{ fontWeight: 700, wordBreak: 'break-word' }}>
              {name}
            </Typography>
          </Box>
        </Stack>
        <Stack spacing={0.75}>
          {rows.map(([label, value]) => (
            <InfoRow key={label} variant="split" label={label} value={value} valueSx={{ wordBreak: 'break-word' }} />
          ))}
        </Stack>
        {!order && (
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('support.ecommerce.orderGone')}
          </Typography>
        )}
      </Stack>
    </Paper>
  );
}
