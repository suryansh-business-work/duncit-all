import { useCallback, useState } from 'react';
import { Alert, Stack, ToggleButton, ToggleButtonGroup } from '@mui/material';
import ReceiptIcon from '@mui/icons-material/ReceiptLong';
import { DuncitButton } from '@duncit/buttons';
import { PAY_METHOD_KEY, PayForm, type PayMethod, type PayValues } from '../forms/pay';
import type { PosOrder, PosPayment } from '../pos.types';
import { useVenueSmartCopy } from '../shared/copy';
import { showPaise } from '../shared/money';
import PosDialog from '../shared/PosDialog';
import SplitChooser from './SplitChooser';
import UpiQr from './UpiQr';
import { usePayments } from './usePayments';
import { useSplit } from './useSplit';

interface Props {
  order: PosOrder;
  symbol: string;
  /** The methods switched on: cash always (first, so the step opens on it), UPI and card by their flags. */
  methods: readonly PayMethod[];
  onClose: () => void;
  /** Paid in full: show the receipt to print. */
  onReceipt: () => void;
}

/**
 * Take payment: split the bill if the guests want to (equally, by item, or any
 * amount typed in), pick how, then record cash or a card, or show a UPI QR. The bill's
 * figures are always the server's; once nothing is due the dialog says so.
 */
export default function PayDialog({ order, symbol, methods, onClose, onReceipt }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const payments = usePayments(order, symbol);
  const split = useSplit(order);
  const [method, setMethod] = useState<PayMethod>('CASH');
  const [upi, setUpi] = useState<PosPayment | null>(null);
  const settled = order.due_paise === 0 && order.pending_paise === 0;
  const backToForm = useCallback(() => setUpi(null), []);

  const submit = async (values: PayValues) => {
    if (method === 'CASH') return payments.payCash(values, split.lineIds);
    if (method === 'CARD') return payments.payCard(values, split.lineIds);
    const started = await payments.startUpi(values, split.lineIds);
    if (started?.status === 'PENDING') setUpi(started);
  };

  const body = () => {
    if (settled) {
      return (
        <Stack spacing={2} role="status">
          <Alert severity="success">{t('venueSmartWebPos.bill.paidInFull')}</Alert>
          <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
            <DuncitButton startIcon={<ReceiptIcon />} onClick={onReceipt} data-testid="pay-receipt">
              {t('venueSmartWebPos.receipt.button')}
            </DuncitButton>
            <DuncitButton variant="contained" onClick={onClose} data-testid="pay-done">
              {t('venueSmartWebPos.bill.done')}
            </DuncitButton>
          </Stack>
        </Stack>
      );
    }
    if (upi) return <UpiQr orderId={order.id} payment={upi} symbol={symbol} onPaid={backToForm} onNewQr={backToForm} />;
    return (
      <Stack spacing={2}>
        {split.shares.length > 0 ? <SplitChooser split={split} duePaise={order.due_paise} symbol={symbol} /> : null}
        {methods.length > 1 ? (
          <ToggleButtonGroup
            exclusive
            fullWidth
            value={method}
            onChange={(_, next: PayMethod | null) => {
              if (next) setMethod(next);
            }}
            aria-label={t('venueSmartWebPos.pay.method')}
          >
            {methods.map((each) => (
              <ToggleButton key={each} value={each} data-testid={`pay-method-${each}`}>
                {t(PAY_METHOD_KEY[each])}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        ) : null}
        {split.amount > 0 || order.due_paise === 0 ? (
          <PayForm
            key={`${method}:${order.version}:${split.by}:${split.amount}`}
            method={method}
            duePaise={order.due_paise}
            amountPaise={split.amount}
            fixed={split.by === 'items'}
            symbol={symbol}
            onSubmit={submit}
            onCancel={onClose}
          />
        ) : null}
      </Stack>
    );
  };

  return (
    <PosDialog open title={t('venueSmartWebPos.pay.title', { vars: { amount: showPaise(order.due_paise, symbol) } })} onClose={onClose} testId="pay-dialog">
      {body()}
    </PosDialog>
  );
}
