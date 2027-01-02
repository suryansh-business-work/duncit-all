import { useState } from 'react';
import { Stack } from '@mui/material';
import PaymentsIcon from '@mui/icons-material/Payments';
import SendIcon from '@mui/icons-material/Send';
import PauseIcon from '@mui/icons-material/Pause';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import PercentIcon from '@mui/icons-material/Percent';
import TableRestaurantIcon from '@mui/icons-material/TableRestaurant';
import MergeIcon from '@mui/icons-material/CallMerge';
import BlockIcon from '@mui/icons-material/Block';
import PrintIcon from '@mui/icons-material/Print';
import { DuncitButton } from '@duncit/buttons';
import { ActionsMenu, type ActionsMenuItem } from '@duncit/ui';
import { VENUE_SMART_FLAGS, type VenueSmartFlagKey } from '@duncit/utils';
import { onPhone } from '../../common/phone';
import type { BillActions } from '../desk/useBillActions';
import type { PosOrder } from '../pos.types';
import { useVenueSmartCopy } from '../shared/copy';
import BillDialogs, { type BillDialog } from './BillDialogs';

interface Props {
  venueId: string;
  order: PosOrder;
  symbol: string;
  actions: BillActions;
  isOn: (flag: VenueSmartFlagKey) => boolean;
  /** Take payment: the bill panel opens the payment dialog (it stays open once the bill is paid, to say so). */
  onPay: () => void;
}

/** The kitchen tickets a bill has printed, each once. */
const kotIdsOf = (order: PosOrder): string[] => [...new Set(order.lines.flatMap((line) => (line.kot_id ? [line.kot_id] : [])))];

/**
 * One main action — Take payment — and beside it the two the counter uses
 * most (Send to kitchen, Hold / Resume). Everything else waits behind "More",
 * and only what is switched on is there.
 */
export default function BillActionsBar({ venueId, order, symbol, actions, isOn, onPay }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const [dialog, setDialog] = useState<BillDialog>(null);
  const busy = actions.busy;
  const unsent = order.lines.some((line) => !line.sent && !line.voided);
  const untouchedMoney = order.paid_paise === 0 && order.pending_paise === 0;
  const more: ActionsMenuItem[] = [
    { key: 'discount', label: t('venueSmartWebPos.bill.addDiscount'), icon: <PercentIcon />, onClick: () => setDialog({ kind: 'discount' }), hidden: !isOn(VENUE_SMART_FLAGS.POS_DISCOUNTS) },
    { key: 'move', label: t('venueSmartWebPos.bill.moveTable'), icon: <TableRestaurantIcon />, onClick: () => setDialog({ kind: 'move' }), hidden: !isOn(VENUE_SMART_FLAGS.TABLES) },
    { key: 'merge', label: t('venueSmartWebPos.bill.merge'), icon: <MergeIcon />, onClick: () => setDialog({ kind: 'merge' }) },
    ...kotIdsOf(order).map((kotId, index) => ({
      key: `kot-${kotId}`,
      label: t('venueSmartWebPos.bill.reprint', { vars: { no: index + 1 } }),
      icon: <PrintIcon />,
      onClick: () => setDialog({ kind: 'kot', kotId }),
    })),
    { key: 'void', label: t('venueSmartWebPos.bill.voidBill'), icon: <BlockIcon />, onClick: () => setDialog({ kind: 'void' }), destructive: true, hidden: !untouchedMoney },
  ].map((item) => ({ ...item, disabled: busy }));

  return (
    <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', alignItems: 'center', rowGap: 1 }} data-testid="pos-bill-actions">
      <DuncitButton variant="contained" startIcon={<PaymentsIcon />} disabled={busy || order.due_paise === 0} onClick={onPay} sx={onPhone({ width: '100%', minHeight: 56 })} data-testid="pos-pay">
        {t('venueSmartWebPos.bill.pay')}
      </DuncitButton>
      {unsent ? (
        <DuncitButton variant="outlined" startIcon={<SendIcon />} disabled={busy} onClick={() => actions.sendKot(order)} sx={onPhone({ flex: 1 })} data-testid="pos-send-kot">
          {t('venueSmartWebPos.bill.sendKot')}
        </DuncitButton>
      ) : null}
      {order.status === 'HELD' ? (
        <DuncitButton startIcon={<PlayArrowIcon />} disabled={busy} onClick={() => actions.resume(order)} sx={onPhone({ flex: 1 })} data-testid="pos-resume">
          {t('venueSmartWebPos.bill.resume')}
        </DuncitButton>
      ) : (
        <DuncitButton startIcon={<PauseIcon />} disabled={busy} onClick={() => actions.hold(order)} sx={onPhone({ flex: 1 })} data-testid="pos-hold">
          {t('venueSmartWebPos.bill.hold')}
        </DuncitButton>
      )}
      <ActionsMenu buttonLabel={t('venueSmartWebPos.bill.more')} actions={more} />
      <BillDialogs venueId={venueId} order={order} symbol={symbol} actions={actions} dialog={dialog} onClose={() => setDialog(null)} />
    </Stack>
  );
}
