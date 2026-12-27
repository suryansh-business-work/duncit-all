import { Divider, Link, Stack, Step, StepLabel, Stepper, Typography } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';

import { OrderedItem } from '../../components/OrderedItem';
import { SummaryRow } from '../../components/SummaryPanel';
import type { StoreOrder } from '../../graphql/orders';
import { formatStoreMoney } from '../../lib/money';
import { useStoreT } from '../../i18n';

/** The courier's events, newest last, as a vertical timeline. */
export function StatusTimeline({ order }: Readonly<{ order: StoreOrder }>) {
  const { t } = useStoreT();
  const { formatDateTime } = useDateFormat();
  if (order.events.length === 0) return null;
  return (
    <Stack spacing={1}>
      <Typography variant="h4" component="h3">
        {t('ecommStore.order.timeline')}
      </Typography>
      <Stepper orientation="vertical" activeStep={order.events.length - 1}>
        {order.events.map((event) => (
          <Step key={`${event.at}:${event.status}`} completed>
            <StepLabel
              optional={
                <Typography variant="caption" color="text.secondary">
                  {[formatDateTime(event.at), event.location, event.note].filter(Boolean).join(' · ')}
                </Typography>
              }
            >
              {event.status}
            </StepLabel>
          </Step>
        ))}
      </Stepper>
      {order.etd && !order.delivered_at ? (
        <Typography variant="body2" sx={{ fontWeight: 700 }}>
          {t('ecommStore.order.eta', { vars: { etd: order.etd } })}
        </Typography>
      ) : null}
      {order.awb ? (
        <Typography variant="body2">
          {t('ecommStore.order.awb', { vars: { courier: order.courier_name, awb: order.awb } })}{' '}
          {order.tracking_url ? (
            <Link href={order.tracking_url} target="_blank" rel="noopener noreferrer">
              {t('ecommStore.order.trackCourier')}
            </Link>
          ) : null}
        </Typography>
      ) : null}
    </Stack>
  );
}

/** What was bought, with any quantity already on a return. */
export function OrderItems({ order }: Readonly<{ order: StoreOrder }>) {
  const { t } = useStoreT();
  return (
    <Stack component="ul" sx={{ listStyle: 'none', p: 0, m: 0, gap: '20px' }}>
      {order.items.map((item) => (
        <OrderedItem
          key={`${item.product_id}:${item.variant_id}`}
          name={item.name}
          detail={[
            item.variant_label,
            t('ecommStore.order.qty', { vars: { qty: item.qty } }),
            item.returned_qty > 0 ? t('ecommStore.order.returnedQty', { vars: { qty: item.returned_qty } }) : '',
          ]
            .filter(Boolean)
            .join(', ')}
          image={item.image_url}
          total={formatStoreMoney(item.line_total, order.currency_symbol)}
        />
      ))}
    </Stack>
  );
}

/** Items, shipping, discount, and what was paid or is due on delivery. */
export function MoneyBreakdown({ order }: Readonly<{ order: StoreOrder }>) {
  const { t } = useStoreT();
  const fmt = (value: number) => formatStoreMoney(value, order.currency_symbol);
  const cod = order.payment_method === 'COD';
  return (
    <Stack spacing={1.5}>
      <SummaryRow label={t('ecommStore.order.itemsTotal')} value={fmt(order.items_total)} />
      <SummaryRow label={t('ecommStore.order.shipping')} value={order.shipping_charge > 0 ? fmt(order.shipping_charge) : t('ecommStore.quote.free')} />
      {order.discount_total > 0 ? <SummaryRow label={t('ecommStore.order.discount')} value={`-${fmt(order.discount_total)}`} /> : null}
      <Divider />
      <SummaryRow label={cod ? t('ecommStore.order.codDue') : t('ecommStore.order.amountPaid')} value={fmt(cod ? order.cod_amount : order.amount_paid)} strong />
    </Stack>
  );
}

/** The delivery address block. */
export function OrderAddress({ order }: Readonly<{ order: StoreOrder }>) {
  const { t } = useStoreT();
  const a = order.shipping_address;
  if (!a) return null;
  return (
    <Stack>
      <Typography variant="h4" component="h3">
        {t('ecommStore.order.deliverTo')}
      </Typography>
      <Typography sx={{ fontWeight: 700 }}>{a.name}</Typography>
      <Typography variant="body2">{[a.line1, a.line2, a.landmark].filter(Boolean).join(', ')}</Typography>
      <Typography variant="body2">{[a.city, a.state, a.pincode].filter(Boolean).join(', ')}</Typography>
      <Typography variant="body2">{a.phone}</Typography>
    </Stack>
  );
}
