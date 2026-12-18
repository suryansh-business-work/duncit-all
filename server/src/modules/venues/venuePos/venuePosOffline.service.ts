import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { z } from 'zod';
import { idField, instantField, parseInput } from '@modules/venues/venueDevice/venueSmart.shared';
import { logs } from '@observability/log';
import { POS_LIMITS, POS_LOG, POS_ORDER_TYPES, POS_POWER, POS_PAYMENT_METHODS } from './venuePos.constants';
import { posCashChange } from './venuePos.math';
import { isDuplicateKey, money, nextVenueNo, notFound, oid, opIdField, openShiftOf, orderNoOf, posActor, recordPosEvent, registerFor, type VenueActor } from './venuePos.shared';
import { loadPosVenue, type PosVenue } from './venuePos.venue';
import { lineInputSchema, priceLine, totalsOf } from './venuePosOrder.lines';
import { VenuePosOrderModel, type IVenuePosOrder } from './venuePosOrder.model';
import type { PosCaller } from './venuePosOrder.service';
import { VenueRegisterModel } from './venueRegister.model';
import type { IVenueShift } from './venueShift.model';

/**
 * Sales a register rang up while it was offline, sent once it is back.
 *
 * Offline means cash only: a card or UPI sale cannot be confirmed without the
 * network, so one is refused. Each sale is applied at most once (its client
 * operation id is unique per venue), so a register may send the same batch
 * again and again. The server prices every sale from the menu itself; when the
 * register charged a different amount, the sale is still recorded — the cash
 * is in the drawer — with a PRICE_CHANGED warning, never more cash than the
 * bill (the rest shows as the drawer's difference at close), and any amount
 * still due left on an open bill for the till to settle.
 */

const saleSchema = z.object({
  client_op_id: opIdField,
  local_no: z.string({ error: 'Send the register’s own number' }).trim().min(1).max(12),
  type: z.enum(POS_ORDER_TYPES, { error: 'Choose dine-in, takeaway or delivery' }),
  lines: z.array(lineInputSchema).min(1, { message: 'A sale has at least one item' }).max(POS_LIMITS.linesPerOrder),
  payment_method: z.enum(POS_PAYMENT_METHODS, { error: 'Choose how the sale was paid' }),
  amount_paise: z.number().int().min(0),
  tendered_paise: z.number().int().min(0),
  created_at: instantField('Send when the sale was made'),
  note: z.string().trim().max(POS_LIMITS.note).nullish(),
});

const syncSchema = z.object({
  register_id: idField('Choose a valid register'),
  sales: z.array(z.unknown()).min(1, { message: 'Send at least one sale' }).max(POS_LIMITS.offlineBatch, { message: `Send at most ${POS_LIMITS.offlineBatch} sales at a time` }),
});

export type OfflineSaleStatus = 'CREATED' | 'DUPLICATE' | 'REFUSED';

export interface OfflineSaleResult {
  client_op_id: string;
  local_no: string;
  status: OfflineSaleStatus;
  order: IVenuePosOrder | null;
  warnings: string[];
  message: string;
}

interface SyncContext {
  actor: VenueActor;
  venue: PosVenue;
  registerId: Types.ObjectId;
  shift: IVenueShift;
}

/** Just enough of a refused sale to tell the register which one it was. */
const saleIdSchema = z.object({ client_op_id: z.string().catch(''), local_no: z.string().catch('') }).catch({ client_op_id: '', local_no: '' });

const refused = (raw: unknown, message: string): OfflineSaleResult => ({ ...saleIdSchema.parse(raw), status: 'REFUSED', order: null, warnings: [], message });

/** A refusal the register may show (a GraphQLError says what was wrong); anything else is logged, never echoed. */
function errorMessage(error: unknown): string {
  if (error instanceof GraphQLError) return error.message;
  logs.server.error(POS_LOG, 'offlineSaleFailed', { error });
  return 'This sale could not be recorded. Send it again.';
}

async function recordSale(sync: SyncContext, sale: z.output<typeof saleSchema>): Promise<OfflineSaleResult> {
  const base = { client_op_id: sale.client_op_id, local_no: sale.local_no };
  const venueId = oid(sync.actor.venueId);
  const again = await VenuePosOrderModel.findOne({ venue_id: venueId, client_op_id: sale.client_op_id });
  if (again) return { ...base, status: 'DUPLICATE', order: again, warnings: [], message: '' };
  if (sale.payment_method !== 'CASH') return { ...base, status: 'REFUSED', order: null, warnings: [], message: 'Only cash sales are taken offline' };
  const lines = sale.lines.map((line, index) => priceLine(sync.venue.menu, { ...line, line_id: null }, index, undefined, true));
  const tax = { tax_mode: sync.venue.tax.tax_mode, gst_pct: sync.venue.tax.gst_pct };
  const { subtotal_paise, discount_paise, taxable_paise, tax_paise, total_paise } = totalsOf(tax, lines, null);
  const totals = { subtotal_paise, discount_paise, taxable_paise, tax_paise, total_paise };
  const cash = Math.min(sale.amount_paise, totals.total_paise);
  const change = money(() => posCashChange(cash, Math.max(sale.tendered_paise, cash)));
  const warnings = sale.amount_paise === totals.total_paise ? [] : ['PRICE_CHANGED'];
  const now = new Date();
  const paid = cash === totals.total_paise;
  const orderNo = orderNoOf(await nextVenueNo('pos_order', venueId));
  try {
    const order = await VenuePosOrderModel.create({
      venue_id: venueId,
      order_no: orderNo,
      client_op_id: sale.client_op_id,
      source: 'OFFLINE',
      local_no: sale.local_no,
      offline_created_at: sale.created_at,
      type: sale.type,
      register_id: sync.registerId,
      shift_id: sync.shift._id,
      lines,
      ...tax,
      ...totals,
      status: paid ? 'PAID' : 'OPEN',
      paid_at: paid ? now : null,
      paid_shift_id: paid ? sync.shift._id : null,
      payments: cash > 0
        ? [{ _id: new Types.ObjectId(), method: 'CASH', amount_paise: cash, status: 'CONFIRMED', client_op_id: sale.client_op_id, register_id: sync.registerId, shift_id: sync.shift._id, tendered_paise: Math.max(sale.tendered_paise, cash), change_paise: change, recorded_by: sync.actor.label, created_at: sale.created_at, confirmed_at: now }]
        : [],
      note: sale.note ?? '',
      created_by: sync.actor.label,
      ops: [sale.client_op_id],
    });
    await recordPosEvent({ venueId, orderId: order._id, shiftId: sync.shift._id, type: 'OFFLINE_SYNCED', actor: sync.actor, data: { order_no: orderNo, local_no: sale.local_no, total_paise: order.total_paise, cash_paise: cash, register_amount_paise: sale.amount_paise } });
    if (warnings.length > 0) logs.server.warn(POS_LOG, 'offlinePriceChanged', { orderNo, localNo: sale.local_no, venueId: venueId.toHexString() });
    return { ...base, status: 'CREATED', order, warnings, message: '' };
  } catch (error) {
    if (!isDuplicateKey(error)) throw error;
    const raced = await VenuePosOrderModel.findOne({ venue_id: venueId, client_op_id: sale.client_op_id });
    return { ...base, status: 'DUPLICATE', order: raced, warnings: [], message: '' };
  }
}

export const venuePosOfflineService = {
  /** Apply a batch, one sale at a time, answering for each. One bad sale never stops the rest. */
  async sync(caller: PosCaller, raw: unknown): Promise<OfflineSaleResult[]> {
    const input = parseInput(syncSchema, raw);
    const registerDoc = (await VenueRegisterModel.findById(oid(input.register_id)).select('venue_id').lean()) ?? notFound('Register');
    const actor = await posActor(caller.ctx, registerDoc.venue_id, caller.session, POS_POWER.payments);
    const register = await registerFor(actor, input.register_id);
    const sync: SyncContext = { actor, venue: await loadPosVenue(register.venue_id), registerId: register._id, shift: await openShiftOf(register._id) };
    const results: OfflineSaleResult[] = [];
    for (const rawSale of input.sales) {
      const parsed = saleSchema.safeParse(rawSale);
      if (!parsed.success) {
        // A failed parse always names at least one problem; the first is what the register shows.
        results.push(refused(rawSale, parsed.error.issues[0].message));
        continue;
      }
      try {
        results.push(await recordSale(sync, parsed.data));
      } catch (error) {
        results.push(refused(rawSale, errorMessage(error)));
      }
    }
    return results;
  },
};
