import { useMutation } from '@apollo/client/react';
import { notifySuccess } from '@duncit/dialogs';
import type { NewBill } from '../bill/orderType';
import type { DiscountValues } from '../forms/discount';
import { toDiscountInput } from '../forms/discount';
import { APPLY_DISCOUNT, CREATE_ORDER, HOLD_ORDER, MERGE_ORDERS, MOVE_TABLE, RESUME_ORDER, SEND_KOT, UPDATE_LINES, VOID_ORDER } from '../pos.mutations';
import type { PosLine, PosOrder } from '../pos.types';
import { useVenueSmartCopy } from '../shared/copy';
import { usePosWrite } from '../shared/usePosWrite';
import { openLineInputs, withQty, type LineInput } from './lines';

/** The list of bills reads again after any change, so its tabs and counts follow. */
const REFRESH = { refetchQueries: ['WebPosOrders'] };

interface Options {
  venueId: string;
  registerId: string;
  /** The bill on the desk; null until the first dish starts one. */
  order: PosOrder | null;
  /** How a new bill starts: dine in (guests and table), takeaway or delivery. */
  newBill: NewBill;
  /** A new bill was made: it becomes the one on the desk. */
  onCreated: (orderId: string) => void;
  /** The bill left the desk (voided). */
  onClosed: () => void;
  /** Read the bill again: it changed on another screen. */
  onStale: () => void;
}

/**
 * Every change the owner makes to a bill at the counter. Each is one action
 * with its own operation id — keyed by the bill and the version it was made
 * on, so a retry of the same tap replays on the server — and answers with the
 * bill as the server now has it (Apollo puts it on screen by its id).
 */
export function useBillActions({ venueId, registerId, order, newBill, onCreated, onClosed, onStale }: Options) {
  const { t } = useVenueSmartCopy();
  const write = usePosWrite(onStale);
  const [create] = useMutation(CREATE_ORDER, REFRESH);
  const [updateLines] = useMutation(UPDATE_LINES, REFRESH);
  const [hold] = useMutation(HOLD_ORDER, REFRESH);
  const [resume] = useMutation(RESUME_ORDER, REFRESH);
  const [sendKot] = useMutation(SEND_KOT, REFRESH);
  const [discount] = useMutation(APPLY_DISCOUNT, REFRESH);
  const [voidOrder] = useMutation(VOID_ORDER, REFRESH);
  const [move] = useMutation(MOVE_TABLE, REFRESH);
  const [merge] = useMutation(MERGE_ORDERS, REFRESH);
  const key = (action: string, bill: PosOrder) => `${action}:${bill.id}:${bill.version}`;

  /** Only a dine-in bill has guests and a table. */
  const seating = newBill.type === 'DINE_IN' ? { guests: newBill.guests, table_id: newBill.tableId || null } : {};

  const saveLines = (bill: PosOrder, lines: LineInput[], voidLineIds?: string[]) =>
    write.run(key(voidLineIds ? 'void-line' : 'lines', bill), (opId, approval) =>
      updateLines({
        variables: {
          input: { order_id: bill.id, client_op_id: opId, expected_version: bill.version, lines, void_line_ids: voidLineIds, approval },
        },
      }),
    );

  const addDish = async (line: LineInput) => {
    if (order) return saveLines(order, [...openLineInputs(order.lines), line]);
    const made = await write.run(`create:${registerId}`, (opId) =>
      create({ variables: { input: { venue_id: venueId, register_id: registerId, client_op_id: opId, type: newBill.type, ...seating, lines: [line] } } }),
    );
    if (made?.data) onCreated(made.data.createVenuePosOrder.id);
    return made;
  };

  const step = async (action: 'hold' | 'resume', bill: PosOrder) => {
    const input = (opId: string) => ({ variables: { input: { order_id: bill.id, client_op_id: opId } } });
    const done = await write.run(key(action, bill), async (opId) => (action === 'hold' ? await hold(input(opId)) : await resume(input(opId))));
    if (done) notifySuccess(t(action === 'hold' ? 'venueSmartWebPos.bill.held' : 'venueSmartWebPos.bill.resumed'));
  };

  return {
    busy: write.busy,
    approval: write.approval,
    addDish,
    setQty: (bill: PosOrder, line: PosLine, qty: number) => saveLines(bill, withQty(bill.lines, line.id, qty)),
    voidLine: (bill: PosOrder, line: PosLine) => saveLines(bill, openLineInputs(bill.lines), [line.id]),
    /** The note is saved with the unsent lines as they are; '' takes it off. */
    setNote: async (bill: PosOrder, note: string) => {
      const done = await write.run(key('note', bill), (opId, approval) =>
        updateLines({ variables: { input: { order_id: bill.id, client_op_id: opId, expected_version: bill.version, lines: openLineInputs(bill.lines), note, approval } } }),
      );
      return done !== null;
    },
    hold: (bill: PosOrder) => step('hold', bill),
    resume: (bill: PosOrder) => step('resume', bill),
    sendKot: async (bill: PosOrder) => {
      const sent = await write.run(key('kot', bill), (opId) => sendKot({ variables: { input: { order_id: bill.id, client_op_id: opId } } }));
      if (!sent?.data) return;
      const fresh = sent.data.sendVenuePosKot.new_kot_ids.length > 0;
      notifySuccess(t(fresh ? 'venueSmartWebPos.bill.kotSent' : 'venueSmartWebPos.bill.nothingToSend'));
    },
    applyDiscount: async (bill: PosOrder, values: DiscountValues) => {
      const done = await write.run(key('discount', bill), (opId, approval) =>
        discount({ variables: { input: { order_id: bill.id, client_op_id: opId, approval, ...toDiscountInput(values) } } }),
      );
      if (done) notifySuccess(t('venueSmartWebPos.discount.applied'));
      return done !== null;
    },
    voidBill: async (bill: PosOrder, reason: string) => {
      const done = await write.run(key('void', bill), (opId, approval) =>
        voidOrder({ variables: { input: { order_id: bill.id, client_op_id: opId, reason, approval } } }),
      );
      if (!done) return false;
      notifySuccess(t('venueSmartWebPos.void.done'));
      onClosed();
      return true;
    },
    moveTable: async (bill: PosOrder, tableId: string | null) => {
      const done = await write.run(key('move', bill), (opId) => move({ variables: { input: { order_id: bill.id, client_op_id: opId, table_id: tableId } } }));
      if (done) notifySuccess(t('venueSmartWebPos.move.done'));
      return done !== null;
    },
    merge: async (bill: PosOrder, sourceId: string) => {
      const done = await write.run(key(`merge-${sourceId}`, bill), (opId) =>
        merge({ variables: { input: { target_order_id: bill.id, source_order_id: sourceId, client_op_id: opId } } }),
      );
      if (done) notifySuccess(t('venueSmartWebPos.merge.done'));
      return done !== null;
    },
  };
}

export type BillActions = ReturnType<typeof useBillActions>;
