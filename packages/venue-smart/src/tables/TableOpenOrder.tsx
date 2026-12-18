import { Card, CardContent, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useFloorCopy } from '../common/copy';
import { useSmartHost } from '../common/host';
import { useCurrencySymbol } from '../common/useCurrencySymbol';
import { showPaise } from '../pos/shared/money';
import type { TableDetail } from './tables.documents';

/** The bill open at the table, with View order to it on the counter; a calm line when there is none. */
export default function TableOpenOrder({ table }: Readonly<{ table: TableDetail }>) {
  const { t } = useFloorCopy();
  const { onNavigate } = useSmartHost();
  const symbol = useCurrencySymbol();
  const order = table.open_order;
  return (
    <Card variant="outlined" data-testid="table-order">
      <CardContent>
        <Stack spacing={1}>
          <Typography variant="h6" component="h2">
            {t('venueSmartFloor.order.heading')}
          </Typography>
          {order ? (
            <>
              <Typography sx={{ fontWeight: 700 }} data-testid="table-order-no">
                {order.order_no}
              </Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="table-order-line">
                {t('venueSmartFloor.order.line', { vars: { status: t(`venueSmartPos.status.${order.status}`), total: showPaise(order.total_paise, symbol) } })}
              </Typography>
              <DuncitButton
                variant="contained"
                aria-label={t('venueSmartFloor.order.viewLabel', { vars: { order: order.order_no } })}
                onClick={() => onNavigate({ to: 'bill', id: order.id, venueId: table.venue_id })}
                sx={{ alignSelf: 'flex-start' }}
                data-testid="table-order-view"
              >
                {t('venueSmartFloor.order.view')}
              </DuncitButton>
            </>
          ) : (
            <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="table-order-none">
              {t('venueSmartFloor.order.none')}
            </Typography>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}
