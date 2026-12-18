import { useState } from 'react';
import { Card, CardContent, Chip, Divider, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import ReceiptIcon from '@mui/icons-material/ReceiptLong';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { VENUE_SMART_FLAGS, type VenueSmartFlagKey } from '@duncit/utils';
import type { BillActions } from '../desk/useBillActions';
import { payMethods } from '../forms/pay';
import PayDialog from '../pay/PayDialog';
import type { PosLine, PosOrder } from '../pos.types';
import { useVenueSmartCopy } from '../shared/copy';
import RefundSection from '../refund/RefundSection';
import BillActionsBar from './BillActionsBar';
import BillLines from './BillLines';
import BillNote from './BillNote';
import BillTotals from './BillTotals';
import NewBillCard from './NewBillCard';
import ReceiptDialog from './ReceiptDialog';
import { ORDER_TYPE_KEY, type NewBill } from './orderType';

interface Props {
  venueId: string;
  order: PosOrder | null;
  symbol: string;
  actions: BillActions;
  isOn: (flag: VenueSmartFlagKey) => boolean;
  newBill: NewBill;
  onNewBill: (bill: NewBill) => void;
  /** Clear the desk for the next bill (this one stays in the list). */
  onClear: () => void;
  onStale: () => void;
  /** The register prints a receipt after each payment: a bill paid in full shows its receipt. */
  receiptAfterPay: boolean;
}

const STATUS_COLOR = { OPEN: 'info', HELD: 'warning', PAID: 'success', VOID: 'default' } as const;

/** The bill on the desk: its items, the server's totals and what can be done with it now. */
export default function BillPanel({ venueId, order, symbol, actions, isOn, newBill, onNewBill, onClear, onStale, receiptAfterPay }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const confirm = useConfirm();
  const [paying, setPaying] = useState(false);
  const [printing, setPrinting] = useState(false);
  if (!order) {
    return (
      <Card variant="outlined">
        <CardContent>
          <NewBillCard venueId={venueId} bill={newBill} onBill={onNewBill} withTables={isOn(VENUE_SMART_FLAGS.TABLES)} />
        </CardContent>
      </Card>
    );
  }
  const live = order.status === 'OPEN' || order.status === 'HELD';
  const settled = order.due_paise === 0 && order.pending_paise === 0;
  const showReceipt = () => {
    setPaying(false);
    setPrinting(true);
  };
  const voidLine = async (line: PosLine) => {
    const sure = await confirm({
      title: t('venueSmartWebPos.void.lineTitle', { vars: { name: line.name } }),
      message: t('venueSmartWebPos.void.lineBody'),
      confirmLabel: t('venueSmartWebPos.void.lineConfirm'),
      destructive: true,
    });
    if (sure) await actions.voidLine(order, line);
  };
  const where = order.table_label ? t('venueSmartWebPos.bill.tableLabel', { vars: { label: order.table_label } }) : t(ORDER_TYPE_KEY[order.type]);

  return (
    <Card variant="outlined" component="section" aria-label={t('venueSmartWebPos.bill.title', { vars: { no: order.order_no } })} data-testid="pos-bill">
      <CardContent>
        <Stack spacing={1.5}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <Stack>
              <Typography variant="h6" component="h2">
                {t('venueSmartWebPos.bill.title', { vars: { no: order.order_no } })}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {where}
              </Typography>
              {order.guests > 1 ? (
                <Typography variant="body2" color="text.secondary">
                  {t('venueSmartWebPos.bill.guestCount', { vars: { count: order.guests } })}
                </Typography>
              ) : null}
            </Stack>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <Chip size="small" color={STATUS_COLOR[order.status]} label={t(`venueSmartWebPos.bill.status.${order.status}`)} data-testid="pos-bill-status" />
              <DuncitButton size="small" startIcon={<AddIcon />} onClick={onClear} data-testid="pos-new-bill-button">
                {t('venueSmartWebPos.bill.newBill')}
              </DuncitButton>
            </Stack>
          </Stack>
          <BillLines lines={order.lines} symbol={symbol} editable={live} busy={actions.busy} onQty={(line, qty) => actions.setQty(order, line, qty)} onVoid={voidLine} />
          <BillNote order={order} live={live} actions={actions} />
          <Divider />
          <BillTotals order={order} symbol={symbol} />
          {order.status === 'VOID' ? null : (
            <DuncitButton size="small" startIcon={<ReceiptIcon />} onClick={showReceipt} sx={{ alignSelf: 'flex-start' }} data-testid="pos-receipt-button">
              {t('venueSmartWebPos.receipt.button')}
            </DuncitButton>
          )}
          {live ? <BillActionsBar venueId={venueId} order={order} symbol={symbol} actions={actions} isOn={isOn} onPay={() => setPaying(true)} /> : null}
          {order.paid_paise > 0 && isOn(VENUE_SMART_FLAGS.POS_REFUNDS) ? <RefundSection venueId={venueId} order={order} symbol={symbol} onStale={onStale} /> : null}
        </Stack>
      </CardContent>
      {paying && !(settled && receiptAfterPay) ? (
        <PayDialog order={order} symbol={symbol} methods={payMethods(isOn)} onClose={() => setPaying(false)} onReceipt={showReceipt} />
      ) : null}
      {printing || (paying && settled && receiptAfterPay) ? (
        <ReceiptDialog
          order={order}
          symbol={symbol}
          onClose={() => {
            setPaying(false);
            setPrinting(false);
          }}
        />
      ) : null}
    </Card>
  );
}
