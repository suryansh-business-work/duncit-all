import type { Types } from 'mongoose';
import { z } from 'zod';
import type { GraphQLContext } from '@context';
import { idField, parseInput } from '@modules/venues/venueDevice/venueSmart.shared';
import { approvalFor } from './venuePos.approval';
import { POS_ERROR, POS_LIMITS, POS_ORDER_TYPES, POS_POWER } from './venuePos.constants';
import {
  badField,
  conflict,
  fail,
  isDuplicateKey,
  nextVenueNo,
  notFound,
  oid,
  opIdField,
  openShiftOf,
  orderNoOf,
  posActor,
  recordPosEvent,
  registerFor,
  type VenueActor,
} from './venuePos.shared';
import { loadPosVenue, tableFor } from './venuePos.venue';
import { committedPaise, linesField, plainLine, priceLine, totalsOf, type PosLineInputRaw } from './venuePosOrder.lines';
import { VenueKotModel } from './venueKot.model';
import { VenuePosOrderModel, type IPosLine, type IVenuePosOrder } from './venuePosOrder.model';
import { assertLive, changeOrder, loadOrder } from './venuePosOrder.write';
import { VenueRegisterModel } from './venueRegister.model';

/** Ringing a bill up and working it: lines, hold and resume, table, void. Merge and discount live beside this. */

export interface PosCaller {
  ctx: GraphQLContext;
  session: string | null | undefined;
}

const createSchema = z.object({
  venue_id: idField('Choose a valid venue'),
  register_id: idField('Choose a valid register'),
  client_op_id: opIdField,
  type: z.enum(POS_ORDER_TYPES, { error: 'Choose dine-in, takeaway or delivery' }),
  table_id: idField('Choose a valid table').nullish(),
  guests: z.number().int().min(0).max(POS_LIMITS.guests, { message: `At most ${POS_LIMITS.guests} guests` }).nullish(),
  lines: linesField.nullish(),
  note: z.string().trim().max(POS_LIMITS.note, { message: `Keep the note under ${POS_LIMITS.note} characters` }).nullish(),
});

const updateSchema = z.object({
  order_id: idField('Choose a valid bill'),
  client_op_id: opIdField,
  expected_version: z.number().int().min(0).nullish(),
  lines: linesField,
  void_line_ids: z.array(idField('Choose a valid line')).max(POS_LIMITS.linesPerOrder).nullish(),
  approval: z.unknown().optional(),
  guests: z.number().int().min(0).max(POS_LIMITS.guests).nullish(),
  note: z.string().trim().max(POS_LIMITS.note).nullish(),
});

const stepSchema = z.object({ order_id: idField('Choose a valid bill'), client_op_id: opIdField });
const moveSchema = stepSchema.extend({ table_id: idField('Choose a valid table').nullish() });
const voidSchema = stepSchema.extend({
  reason: z.string({ error: 'Say why the bill is voided' }).trim().min(2, { message: 'Say why the bill is voided' }).max(POS_LIMITS.reason),
  approval: z.unknown().optional(),
});

/** The bill and the actor allowed to work it. A bill of another venue reads as not found to a device. */
export async function orderAndActor(caller: PosCaller, orderId: string, power: (typeof POS_POWER)[keyof typeof POS_POWER]) {
  const order = await loadOrder(oid(orderId));
  const actor = await posActor(caller.ctx, order.venue_id, caller.session, power);
  return { order, actor };
}

export const registerOfOrder = async (order: Pick<IVenuePosOrder, 'register_id'>) =>
  (await VenueRegisterModel.findById(order.register_id)) ?? notFound('Register');

/** The unsent lines as the register now wants them, beside the sent ones it may only void. */
function nextLines(order: IVenuePosOrder, wanted: PosLineInputRaw[], voids: Set<string>, menu: Parameters<typeof priceLine>[0]): IPosLine[] {
  const unsent = new Set(order.lines.filter((line) => !line.kot_id).map((line) => line._id.toHexString()));
  const sent = order.lines.filter((line) => line.kot_id);
  for (const id of voids) {
    if (!sent.some((line) => line._id.toHexString() === id && !line.voided)) badField('void_line_ids', 'Only an item already sent to the kitchen is voided');
  }
  const kept = sent.map((line) => (voids.has(line._id.toHexString()) ? { ...plainLine(line), voided: true, voided_at: new Date() } : plainLine(line)));
  const fresh = wanted.map((input, index) => {
    if (input.line_id && !unsent.has(input.line_id)) badField(`lines.${index}.line_id`, 'That item was already sent to the kitchen: void it instead');
    return priceLine(menu, input, index, input.line_id ? oid(input.line_id) : undefined);
  });
  return [...kept, ...fresh];
}

/** A bill may never drop below the money already in or on its way. */
function assertCovers(order: IVenuePosOrder, totalPaise: number) {
  if (totalPaise < committedPaise(order)) fail(POS_ERROR.overpayment, 'The bill cannot drop below what has already been paid');
}

/**
 * The kitchen reads a bill's note on its tickets: one written after they were
 * sent goes on those not ready yet. Run again by a retry, it changes nothing.
 */
async function noteToTickets(order: IVenuePosOrder, note: string | null | undefined) {
  if (typeof note !== 'string') return;
  await VenueKotModel.updateMany({ order_id: order._id, status: { $in: ['NEW', 'PREPARING'] } }, { $set: { note: order.note } });
}

export const venuePosOrderService = {
  async create(caller: PosCaller, raw: unknown) {
    const input = parseInput(createSchema, raw);
    const actor = await posActor(caller.ctx, input.venue_id, caller.session, POS_POWER.billing);
    const venueId = oid(actor.venueId);
    const again = await VenuePosOrderModel.findOne({ venue_id: venueId, client_op_id: input.client_op_id });
    if (again) return again;
    const register = await registerFor(actor, input.register_id);
    const shift = await openShiftOf(register._id);
    const venue = await loadPosVenue(venueId);
    const lines = (input.lines ?? []).map((line, index) => priceLine(venue.menu, { ...line, line_id: null }, index));
    const table = await tableFor(venueId, input.table_id);
    const base = { tax_mode: venue.tax.tax_mode, gst_pct: venue.tax.gst_pct };
    const { subtotal_paise, discount_paise, taxable_paise, tax_paise, total_paise } = totalsOf(base, lines, null);
    const totals = { subtotal_paise, discount_paise, taxable_paise, tax_paise, total_paise };
    const orderNo = orderNoOf(await nextVenueNo('pos_order', venueId));
    try {
      const order = await VenuePosOrderModel.create({
        venue_id: venueId,
        order_no: orderNo,
        client_op_id: input.client_op_id,
        type: input.type,
        ...table,
        guests: input.guests ?? 1,
        register_id: register._id,
        shift_id: shift._id,
        lines,
        ...base,
        ...totals,
        note: input.note ?? '',
        created_by: actor.label,
        ops: [input.client_op_id],
      });
      await recordPosEvent({ venueId, orderId: order._id, shiftId: shift._id, type: 'ORDER_CREATED', actor, data: { order_no: orderNo, total_paise: order.total_paise } });
      return order;
    } catch (error) {
      // Two taps of the same create raced: the database kept one; answer with it.
      if (!isDuplicateKey(error)) throw error;
      return (await VenuePosOrderModel.findOne({ venue_id: venueId, client_op_id: input.client_op_id })) ?? conflict();
    }
  },

  async updateLines(caller: PosCaller, raw: unknown) {
    const input = parseInput(updateSchema, raw);
    const { order, actor } = await orderAndActor(caller, input.order_id, POS_POWER.billing);
    if (order.ops.includes(input.client_op_id)) {
      await noteToTickets(order, input.note);
      return order;
    }
    const voids = new Set(input.void_line_ids ?? []);
    const approval = voids.size > 0 ? await approvalFor(actor, await registerOfOrder(order), input.approval) : null;
    const venue = await loadPosVenue(order.venue_id);
    const change = await changeOrder(order._id, input.client_op_id, (current) => {
      assertLive(current);
      if (typeof input.expected_version === 'number' && current.version !== input.expected_version) conflict();
      const lines = nextLines(current, input.lines, voids, venue.menu);
      const totals = totalsOf(current, lines, current.discount);
      assertCovers(current, totals.total_paise);
      return {
        $set: {
          lines,
          ...totals,
          ...(typeof input.guests === 'number' ? { guests: input.guests } : {}),
          ...(typeof input.note === 'string' ? { note: input.note } : {}),
        },
      };
    });
    await noteToTickets(change.order, input.note);
    if (change.applied && approval) {
      for (const lineId of voids) {
        await recordPosEvent({ venueId: order.venue_id, orderId: order._id, type: 'LINE_VOIDED', actor, approvedByStaffId: approval.staffId, data: { line_id: lineId, approved_by: approval.by } });
      }
    }
    return change.order;
  },

  async hold(caller: PosCaller, raw: unknown) {
    const input = parseInput(stepSchema, raw);
    const { order, actor } = await orderAndActor(caller, input.order_id, POS_POWER.billing);
    return (await changeOrder(order._id, input.client_op_id, (current) => {
      assertLive(current);
      return current.status === 'HELD' ? {} : { $set: { status: 'HELD', held_at: new Date(), held_by: actor.label } };
    })).order;
  },

  async resume(caller: PosCaller, raw: unknown) {
    const input = parseInput(stepSchema, raw);
    const { order } = await orderAndActor(caller, input.order_id, POS_POWER.billing);
    return (await changeOrder(order._id, input.client_op_id, (current) => {
      assertLive(current);
      // The same bill comes back: same id, same number, same lines. Nothing is copied.
      return current.status === 'OPEN' ? {} : { $set: { status: 'OPEN', held_at: null, held_by: '' } };
    })).order;
  },

  async moveTable(caller: PosCaller, raw: unknown) {
    const input = parseInput(moveSchema, raw);
    const { order } = await orderAndActor(caller, input.order_id, POS_POWER.billing);
    const table = await tableFor(order.venue_id, input.table_id);
    return (await changeOrder(order._id, input.client_op_id, (current) => {
      assertLive(current);
      return { $set: table };
    })).order;
  },

  /** Void a bill nothing was paid on. Paid money comes back through a refund, never a void. */
  async voidOrder(caller: PosCaller, raw: unknown) {
    const input = parseInput(voidSchema, raw);
    const { order, actor } = await orderAndActor(caller, input.order_id, POS_POWER.billing);
    if (order.ops.includes(input.client_op_id)) return order;
    const approval = await approvalFor(actor, await registerOfOrder(order), input.approval);
    const change = await changeOrder(order._id, input.client_op_id, (current) => {
      assertLive(current);
      if (committedPaise(current) > 0) fail(POS_ERROR.closed, 'Money was taken on this bill: refund it instead of voiding');
      return { $set: { status: 'VOID', voided_at: new Date(), void_reason: input.reason, voided_by: approval.by } };
    });
    await auditVoid(order, actor, approval.staffId, input.reason);
    return change.order;
  },
};

async function auditVoid(order: IVenuePosOrder, actor: VenueActor, staffId: Types.ObjectId | null, reason: string) {
  // A bill is voided once: a void that raced in as a replay finds its line already there.
  await recordPosEvent({ venueId: order.venue_id, orderId: order._id, type: 'ORDER_VOIDED', actor, approvedByStaffId: staffId, data: { order_no: order.order_no, total_paise: order.total_paise, reason }, dedupeKey: `void:${order._id.toHexString()}` });
}
