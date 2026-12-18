/**
 * A tiny stand-in for the POS server behind the counter suites: one bill whose
 * every write answers the bill as the test sets it next, every operation it was
 * sent recorded, and the menu interactions the suites repeat.
 */
import { fireEvent, screen, within } from '@testing-library/react';
import type { ScriptedAnswer, ScriptedResult, SentOperation } from './scriptedLink';
import { m, menu, mountSmart, order, orderList, payment, posTool, q, register, row } from './posFixtures';
import type { VenueSmartFlagKey } from '@duncit/utils';
import type { ToolTabControl } from '../../src/pos';

type Bill = Record<string, unknown>;

/** The write operations that answer `{ <field>: bill }`. */
const ORDER_WRITES: Record<string, string> = {
  WebPosCreateOrder: 'createVenuePosOrder',
  WebPosUpdateLines: 'updateVenuePosOrderLines',
  WebPosHold: 'holdVenuePosOrder',
  WebPosResume: 'resumeVenuePosOrder',
  WebPosMoveTable: 'moveVenuePosOrderTable',
  WebPosMerge: 'mergeVenuePosOrders',
  WebPosDiscount: 'applyVenuePosDiscount',
  WebPosVoid: 'voidVenuePosOrder',
  WebPosRequestRefund: 'requestVenuePosRefund',
  WebPosApproveRefund: 'approveVenuePosRefund',
  WebPosRejectRefund: 'rejectVenuePosRefund',
};

export interface DeskServer {
  sent: SentOperation[];
  /** The bill every read and write answers with now. */
  bill: Bill;
  /** What the next write of this name answers: an error, or the bill after it. */
  next: Record<string, ScriptedAnswer[]>;
}

/** The counter with an open till, its bill answered from `server.bill`. */
interface DeskOptions {
  flags?: VenueSmartFlagKey[];
  extra?: Record<string, ScriptedAnswer>;
  dishes?: unknown[];
  billsTab?: ToolTabControl;
  openBillId?: string | null;
}

export function mountDesk(server: DeskServer, { flags, extra = {}, dishes, billsTab, openBillId }: DeskOptions = {}) {
  const queued = (name: string, field: string) => (variables: Record<string, unknown>) => {
    const answer = server.next[name]?.shift();
    if (answer !== undefined) {
      const result = typeof answer === 'function' ? answer(variables) : answer;
      // A refusal, or a slow answer still on its way, goes to the page as it is.
      if (result instanceof Error || result instanceof Promise) return result;
      server.bill = result;
    }
    return m({ [field]: server.bill });
  };
  const writes = Object.fromEntries(Object.entries(ORDER_WRITES).map(([name, field]) => [name, queued(name, field)]));
  return mountSmart(posTool({ billsTab, openBillId }), {
    flags,
    sent: server.sent,
    answers: {
      WebPosRegisters: q({ venueRegisters: [register()] }),
      WebPosMenu: q({ venuePosMenu: dishes ? menu({ dishes }) : menu() }),
      // The list shows the same bill as the server has it now (the cache keeps one copy of each bill).
      WebPosOrders: () => {
        const { id, order_no, type, table_label, status, total_paise, due_paise, created_at } = server.bill;
        return q({ venuePosOrders: orderList([row({ id, order_no, type, table_label, status, total_paise, due_paise, created_at })]) });
      },
      WebPosOrder: () => q({ venuePosOrder: server.bill }),
      WebPosTables: q({ venueTables: { tables: [] } }),
      ...writes,
      ...extra,
    },
  });
}

export const deskServer = (bill: Bill = order(), next: Record<string, ScriptedAnswer[]> = {}): DeskServer => ({ sent: [], bill, next });

/** Tap a dish on the menu. */
export async function tapDish(id: string) {
  fireEvent.click(await screen.findByTestId(`pos-dish-${id}`));
}

/** Put the server's bill on the desk by ringing up its first dish. */
export async function openBill() {
  await tapDish('d-chai');
  return screen.findByTestId('pos-bill');
}

/** Choose an option in a select field by its label. */
export async function choose(label: string, option: string) {
  fireEvent.mouseDown(screen.getByLabelText(label));
  fireEvent.click(within(await screen.findByRole('listbox')).getByText(option));
}

/** Open the bill's More menu and pick an item. */
export async function more(item: string) {
  fireEvent.click(screen.getByRole('button', { name: 'More for this bill' }));
  fireEvent.click(await screen.findByRole('menuitem', { name: item }));
}

/** The `input` of every operation sent with this name. */
export const inputsOf = (server: DeskServer, name: string) =>
  server.sent.filter((op) => op.name === name).map((op) => op.variables.input as Record<string, unknown>);

/** A paid version of the default bill, as the server answers it. */
export const paidBill = order({ status: 'PAID', paid_paise: 4000, due_paise: 0, version: 2, payments: [payment()] });

/** A payment write that answers the bill after it and the payment it made. */
export const paymentAnswer =
  (server: DeskServer, field: string, after: Record<string, unknown>, made: Record<string, unknown> | null) =>
  (_variables?: Record<string, unknown>): ScriptedResult => {
    server.bill = after;
    return m({ [field]: { order: after, payment: made } });
  };

/** The bill open, then its payment dialog. */
export async function openPay() {
  await openBill();
  fireEvent.click(screen.getByTestId('pos-pay'));
  return screen.findByTestId('pay-dialog');
}
