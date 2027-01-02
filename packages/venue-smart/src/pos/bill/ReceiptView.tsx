import { Divider, Stack, Typography } from '@mui/material';
import { formatDateTime } from '@duncit/app-settings';
import { useIsPhone } from '../../common/phone';
import { PAY_METHOD_KEY } from '../forms/pay';
import type { PosLine, PosOrder } from '../pos.types';
import { useVenueSmartCopy } from '../shared/copy';
import { showPaise } from '../shared/money';
import BillTotals from './BillTotals';

/** A line's size, choices and note, as the receipt prints them under it. */
const extrasOf = (line: PosLine) => [line.size, ...line.modifiers.map((each) => each.name), line.note].filter(Boolean).join(' · ');

/** The receipt as it prints: the venue, the bill, its items, the server's totals and how it was paid. */
export default function ReceiptView({ order, symbol }: Readonly<{ order: PosOrder; symbol: string }>) {
  const { t } = useVenueSmartCopy();
  const phone = useIsPhone();
  const receipt = order.receipt;
  const paid = order.payments.filter((payment) => payment.status === 'CONFIRMED');
  return (
    <Stack spacing={1} data-testid="pos-receipt">
      {receipt ? (
        <Stack sx={{ alignItems: 'center', textAlign: 'center' }}>
          <Typography variant="h6" component="p">
            {receipt.venue_name}
          </Typography>
          {receipt.venue_area ? <Typography variant="body2">{receipt.venue_area}</Typography> : null}
          <Typography variant="body2">{t('venueSmartWebPos.receipt.register', { vars: { name: receipt.register_name } })}</Typography>
        </Stack>
      ) : null}
      <Typography variant="body2">{t('venueSmartWebPos.receipt.billNo', { vars: { no: order.order_no } })}</Typography>
      <Typography variant="body2">{t('venueSmartWebPos.receipt.when', { vars: { when: formatDateTime(order.paid_at ?? order.created_at) } })}</Typography>
      <Divider />
      {order.lines
        .filter((line) => !line.voided)
        .map((line) => (
          <Stack key={line.id} direction="row" spacing={1} sx={{ justifyContent: 'space-between' }} data-testid={`pos-receipt-line-${line.id}`}>
            <Stack>
              <Typography variant="body2">{`${line.qty} × ${line.name}`}</Typography>
              {extrasOf(line) ? (
                <Typography variant="caption" color="text.secondary">
                  {extrasOf(line)}
                </Typography>
              ) : null}
            </Stack>
            <Typography variant="body2">{showPaise(line.line_paise, symbol)}</Typography>
          </Stack>
        ))}
      <Divider />
      <BillTotals order={order} symbol={symbol} testIdRoot="receipt" />
      {paid.length > 0 ? (
        <Stack spacing={0.5} data-testid="pos-receipt-payments">
          <Typography variant="subtitle2" component="p">
            {t('venueSmartWebPos.receipt.paidBy')}
          </Typography>
          {paid.map((payment) => (
            <Stack key={payment.id}>
              <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                <Typography variant="body2">{t(PAY_METHOD_KEY[payment.method])}</Typography>
                <Typography variant="body2">{showPaise(payment.amount_paise, symbol)}</Typography>
              </Stack>
              {phone && payment.change_paise ? (
                <Typography variant="caption" color="text.secondary">
                  {t('venueSmartPos.receipt.change', { vars: { change: showPaise(payment.change_paise, symbol) } })}
                </Typography>
              ) : null}
            </Stack>
          ))}
        </Stack>
      ) : null}
      <Typography variant="body2" sx={{ textAlign: 'center', pt: 1 }}>
        {t('venueSmartWebPos.receipt.thanks')}
      </Typography>
    </Stack>
  );
}
