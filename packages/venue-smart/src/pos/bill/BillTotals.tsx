import { Divider, Stack, Typography } from '@mui/material';
import type { PosOrder } from '../pos.types';
import { useVenueSmartCopy } from '../shared/copy';
import { showPaise } from '../shared/money';

interface Row {
  key: string;
  label: string;
  paise: number;
  /** Shown even at zero. */
  always?: boolean;
}

/** The server's totals for the bill, exactly as it answered them — never a local sum. */
export default function BillTotals({ order, symbol, testIdRoot = 'pos' }: Readonly<{ order: PosOrder; symbol: string; testIdRoot?: string }>) {
  const { t } = useVenueSmartCopy();
  const rows: Row[] = [
    { key: 'subtotal', label: t('venueSmartWebPos.bill.subtotal'), paise: order.subtotal_paise, always: true },
    { key: 'discount', label: t('venueSmartWebPos.bill.discount'), paise: -order.discount_paise },
    { key: 'tax', label: t('venueSmartWebPos.bill.tax'), paise: order.tax_paise },
  ];
  const after: Row[] = [
    { key: 'paid', label: t('venueSmartWebPos.bill.paid'), paise: order.paid_paise },
    { key: 'pending', label: t('venueSmartWebPos.bill.pending'), paise: order.pending_paise },
    { key: 'refunded', label: t('venueSmartWebPos.bill.refunded'), paise: order.refunded_paise },
  ];
  const line = (row: Row) =>
    row.always || row.paise !== 0 ? (
      <Stack key={row.key} direction="row" sx={{ justifyContent: 'space-between' }} data-testid={`${testIdRoot}-total-${row.key}`}>
        <Typography variant="body2">{row.label}</Typography>
        <Typography variant="body2">{row.paise < 0 ? `− ${showPaise(-row.paise, symbol)}` : showPaise(row.paise, symbol)}</Typography>
      </Stack>
    ) : null;
  return (
    <Stack spacing={0.5} aria-live="polite" data-testid={`${testIdRoot}-bill-totals`}>
      {rows.map(line)}
      <Divider />
      <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
        <Typography variant="h6" component="p">
          {t('venueSmartWebPos.bill.total')}
        </Typography>
        <Typography variant="h6" component="p" data-testid={`${testIdRoot}-total`}>
          {showPaise(order.total_paise, symbol)}
        </Typography>
      </Stack>
      {after.map(line)}
      {order.status === 'OPEN' || order.status === 'HELD' ? (
        <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
          <Typography sx={{ fontWeight: 'fontWeightBold' }}>{t('venueSmartWebPos.bill.due')}</Typography>
          <Typography sx={{ fontWeight: 'fontWeightBold' }} data-testid={`${testIdRoot}-due`}>
            {showPaise(order.due_paise, symbol)}
          </Typography>
        </Stack>
      ) : null}
    </Stack>
  );
}
