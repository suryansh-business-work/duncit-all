import { DiscountForm, type DiscountValues } from '../forms/discount';
import { ReasonForm, type ReasonValues } from '../forms/reason';
import type { PosOrder } from '../pos.types';
import { useVenueSmartCopy } from '../shared/copy';
import PosDialog from '../shared/PosDialog';
import type { BillActions } from '../desk/useBillActions';
import MergeDialog from './MergeDialog';
import MoveTableDialog from './MoveTableDialog';
import KotDialog from './KotDialog';

/** Which of the bill's dialogs is open. */
export type BillDialog = { kind: 'discount' } | { kind: 'void' } | { kind: 'move' } | { kind: 'merge' } | { kind: 'kot'; kotId: string } | null;

interface Props {
  venueId: string;
  order: PosOrder;
  symbol: string;
  actions: BillActions;
  dialog: BillDialog;
  onClose: () => void;
}

/** The bill's secondary steps, each in its own small dialog: discount, void, move table, merge, reprint a ticket. */
export default function BillDialogs({ venueId, order, symbol, actions, dialog, onClose }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const closeIf = (done: boolean) => {
    if (done) onClose();
  };
  const discount = async (values: DiscountValues) => closeIf(await actions.applyDiscount(order, values));
  const voidBill = async (values: ReasonValues) => closeIf(await actions.voidBill(order, values.reason.trim()));

  return (
    <>
      <PosDialog open={dialog?.kind === 'discount'} title={t('venueSmartWebPos.discount.title')} onClose={onClose} testId="discount-dialog">
        <DiscountForm subtotalPaise={order.subtotal_paise} symbol={symbol} onSubmit={discount} onCancel={onClose} />
      </PosDialog>
      <PosDialog open={dialog?.kind === 'void'} title={t('venueSmartWebPos.void.title', { vars: { no: order.order_no } })} onClose={onClose} testId="void-dialog">
        <ReasonForm body={t('venueSmartWebPos.void.body')} submitLabel={t('venueSmartWebPos.void.confirm')} testId="void" onSubmit={voidBill} onCancel={onClose} />
      </PosDialog>
      {dialog?.kind === 'move' ? <MoveTableDialog venueId={venueId} order={order} actions={actions} onClose={onClose} /> : null}
      {dialog?.kind === 'merge' ? <MergeDialog venueId={venueId} order={order} symbol={symbol} actions={actions} onClose={onClose} /> : null}
      {dialog?.kind === 'kot' ? <KotDialog kotId={dialog.kotId} onClose={onClose} /> : null}
    </>
  );
}
