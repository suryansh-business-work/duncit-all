import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { YStack } from 'tamagui';

import { DuncitDialog } from '@/components/DuncitDialog';
import type { VsPosBillFragment } from '@/generated/graphql/graphql';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';

import { useVenueSmartFlags } from '../shared/useVenueSmartFlags';
import { ActionRow } from './ActionRow';
import { DiscountDialog } from './DiscountDialog';
import { KotReprintDialog } from './KotReprintDialog';
import { MergeDialog } from './MergeDialog';
import { MoveTableDialog } from './MoveTableDialog';
import { VsPosHoldDocument } from './mutations';
import { usePosNav } from './posNav';
import { billTickets } from './printText';
import { usePosRequest } from './usePosRequest';
import type { PosWrite } from './usePosWrite';
import { VoidDialog } from './VoidDialog';

/** Which of the bill's extra steps is open. */
export type BillDialog = 'more' | 'discount' | 'void' | 'move' | 'merge' | 'kot' | null;

interface Props {
  venueId: string;
  bill: VsPosBillFragment;
  write: PosWrite;
  dialog: BillDialog;
  setDialog: (next: BillDialog) => void;
  onBill: (next: VsPosBillFragment) => void;
}

/** "More" on an open bill: add items, discount, hold, move, merge, reprint a kitchen ticket or cancel; only what is switched on. */
export function BillActions({ venueId, bill, write, dialog, setDialog, onBill }: Readonly<Props>) {
  const { t } = useTranslation();
  const isOn = useVenueSmartFlags();
  const navigation = usePosNav();
  const request = usePosRequest();
  const close = () => setDialog(null);
  const done = (next: VsPosBillFragment) => {
    onBill(next);
    close();
  };
  const hold = () => {
    close();
    fireAndForget(
      write.run(
        `hold:${bill.id}:${bill.version}`,
        (opId) => request(VsPosHoldDocument, { input: { order_id: bill.id, client_op_id: opId } }),
        (data) => onBill(data.holdVenuePosOrder),
      ),
    );
  };
  const addItems = () => {
    close();
    navigation.navigate('VenueSmartPosOrder', {
      registerId: bill.register_id,
      type: bill.type,
      orderId: bill.id,
    });
  };
  const asking = write.ask !== null;
  const canVoid = bill.paid_paise === 0 && bill.pending_paise === 0;
  const shared = { bill, write, onClose: close, onDone: done };
  return (
    <>
      <DuncitDialog
        open={dialog === 'more'}
        onClose={close}
        testID="pos-bill-actions"
        title={t('venueSmartPos.bill.more')}
        closeLabel={t('venueSmartPos.common.close')}
      >
        <YStack>
          <ActionRow
            testID="pos-action-add"
            icon="add"
            label={t('venueSmartPos.actions.addItems')}
            onPress={addItems}
          />
          {isOn(VENUE_SMART_FLAGS.POS_DISCOUNTS) ? (
            <ActionRow
              testID="pos-action-discount"
              divided
              icon="percent"
              label={t('venueSmartPos.actions.discount')}
              onPress={() => setDialog('discount')}
            />
          ) : null}
          <ActionRow
            testID="pos-action-hold"
            divided
            icon="pause"
            label={t('venueSmartPos.actions.hold')}
            onPress={hold}
          />
          {isOn(VENUE_SMART_FLAGS.TABLES) ? (
            <ActionRow
              testID="pos-action-move"
              divided
              icon="swap-horiz"
              label={t('venueSmartPos.actions.move')}
              onPress={() => setDialog('move')}
            />
          ) : null}
          <ActionRow
            testID="pos-action-merge"
            divided
            icon="call-merge"
            label={t('venueSmartPos.actions.merge')}
            onPress={() => setDialog('merge')}
          />
          {billTickets(bill).length > 0 ? (
            <ActionRow
              testID="pos-action-kot"
              divided
              icon="print"
              label={t('venueSmartPos.actions.reprintKot')}
              onPress={() => setDialog('kot')}
            />
          ) : null}
          {canVoid ? (
            <ActionRow
              testID="pos-action-void"
              divided
              icon="delete-outline"
              label={t('venueSmartPos.actions.void')}
              danger
              onPress={() => setDialog('void')}
            />
          ) : null}
        </YStack>
      </DuncitDialog>
      <DiscountDialog open={dialog === 'discount' && !asking} {...shared} />
      <VoidDialog open={dialog === 'void' && !asking} {...shared} />
      <MoveTableDialog open={dialog === 'move' && !asking} venueId={venueId} {...shared} />
      <MergeDialog open={dialog === 'merge' && !asking} venueId={venueId} {...shared} />
      <KotReprintDialog open={dialog === 'kot'} bill={bill} onClose={close} />
    </>
  );
}
