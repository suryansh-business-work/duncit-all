import { Avatar, Box, Chip, Divider, Stack, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import LocalShippingIcon from '@mui/icons-material/LocalShipping';
import StorefrontIcon from '@mui/icons-material/Storefront';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { DuncitButton } from '@duncit/buttons';
import BrandLineGroups from './BrandLineGroups';
import OrderTrackingTimeline from './OrderTrackingTimeline';
import OrderStatusNotes from '../orders-history-page/OrderStatusNotes';
import {
  buildOrderTimeline,
  deliveryEstimate,
  formatMoney,
  fulfilmentLabel,
  statusLabel,
  trackingUrl,
} from '@duncit/utils';
import type { ProductOrder } from './productOrders';
import { useTranslation } from '../../i18n/useTranslation';

/** One product order: fulfilment/status chips, line items by brand, the ship/pickup
 * tracking block, then the fulfilment timeline. */
export default function PodProductOrderItem({ order }: Readonly<{ order: ProductOrder }>) {
  const { t } = useTranslation();
  const isShip = order.fulfilment_method === 'SHIP';
  const track = trackingUrl(order.shiprocket.awb);
  const steps = buildOrderTimeline(order, t);
  const estimate = deliveryEstimate(order);

  return (
    <Box data-testid={`po-item-${order.id}`} sx={{ bgcolor: 'action.hover', borderRadius: '16px', p: 1.5 }}>
      <Stack
        direction="row"
        spacing={0.75}
        sx={{
          alignItems: "center",
          flexWrap: "wrap",
          mb: 1
        }}>
        <Chip
          size="small"
          icon={isShip ? <LocalShippingIcon /> : <StorefrontIcon />}
          label={fulfilmentLabel(order.fulfilment_method, t)}
          sx={{ bgcolor: 'background.paper' }}
        />
        <Chip
          size="small"
          label={statusLabel(order.fulfilment_status, t)}
          sx={(theme) => ({ bgcolor: alpha(theme.palette.primary.main, 0.12), color: 'primary.main' })}
        />
        <Box sx={{ flex: 1 }} />
        <Typography variant="caption" sx={{
          color: "text.secondary"
        }}>
          #{order.order_no}
        </Typography>
      </Stack>

      <OrderStatusNotes order={order} />
      {estimate && (
        <Typography variant="caption" data-testid={`po-estimate-${order.id}`} sx={{ color: 'text.secondary', display: 'block', mb: 1 }}>
          {t('mweb.podShopOrders.courierEstimate', { vars: { date: estimate } })}
        </Typography>
      )}

      <BrandLineGroups
        lines={order.line_items}
        renderLine={(li) => (
          <Stack
            key={`${li.product_id}-${li.variant_id || 'base'}`}
            component="li"
            direction="row"
            spacing={1}
            sx={{
              alignItems: "center"
            }}
          >
            <Avatar alt="" src={li.image_url || undefined} variant="rounded" sx={{ width: 34, height: 34, bgcolor: 'action.hover' }} />
            <Typography variant="body2" sx={{ flex: 1, minWidth: 0 }} noWrap>
              {li.name}
              {li.variant_label ? ` — ${li.variant_label}` : ''} × {li.qty}
            </Typography>
            <Typography variant="body2" sx={{
              fontWeight: 700
            }}>
              {formatMoney(li.gross, { symbol: order.currency_symbol })}
            </Typography>
          </Stack>
        )}
      />

      <Divider sx={{ my: 1 }} />

      {isShip ? (
        <Stack spacing={0.5} sx={{ mb: 1 }}>
          {order.shiprocket.awb && (
            <Typography variant="caption" sx={{
              color: "text.secondary"
            }}>
              {t('mweb.podHistory.awb', { vars: { awb: order.shiprocket.awb } })}
              {order.shiprocket.courier_name ? ` · ${order.shiprocket.courier_name}` : ''}
            </Typography>
          )}
          <DuncitButton
            component="a"
            size="small"
            variant="outlined"
            startIcon={<OpenInNewIcon />}
            href={track || undefined}
            target="_blank"
            rel="noopener"
            disabled={!track}
            data-testid={`po-track-${order.id}`}
            sx={{ alignSelf: 'flex-start' }}
          >
            {t('mweb.podHistory.trackShipment')}
          </DuncitButton>
        </Stack>
      ) : (
        <Typography
          variant="caption"
          sx={{
            color: "text.secondary",
            mb: 1,
            display: 'block'
          }}>
          {t('mweb.podHistory.pickupCode')} <b>{order.pickup_ref || '—'}</b>
          {order.pickup_location_id ? ` · ${order.pickup_location_id}` : ''}
        </Typography>
      )}

      <OrderTrackingTimeline steps={steps} testId={`pod-order-timeline-${order.id}`} />
    </Box>
  );
}
