import { Types } from 'mongoose';
import { z } from 'zod';
import { idField, parseInput } from '@modules/venues/venueDevice/venueSmart.shared';
import { POS_ERROR, POS_KOT_STATUSES, POS_LOG, POS_POWER, type PosKotStatus, type PosStation } from './venuePos.constants';
import { fail, isDuplicateKey, iso, kotNoOf, nextVenueNo, notFound, oid, opIdField, posActor } from './venuePos.shared';
import { VenueKotModel, type IVenueKot } from './venueKot.model';
import type { IPosLine, IVenuePosOrder } from './venuePosOrder.model';
import { orderAndActor, type PosCaller } from './venuePosOrder.service';
import { plainLine } from './venuePosOrder.lines';
import { changeOrder } from './venuePosOrder.write';
import { logs } from '@observability/log';
import { inSequence } from '@utils/in-sequence';

/**
 * Kitchen tickets. Sending stamps each unsent line with the ticket it goes on
 * FIRST (one guarded write on the bill), then writes the tickets: a resend, a
 * retry or a second tap finds those lines already sent and adds nothing. A
 * ticket whose write was cut off is written by the next send of that bill.
 */

const sendSchema = z.object({ order_id: idField('Choose a valid bill'), client_op_id: opIdField });
const statusSchema = z.object({ kot_id: idField('Choose a valid ticket'), status: z.enum(POS_KOT_STATUSES, { error: 'Choose a valid step' }) });

const STEP: Readonly<Record<PosKotStatus, number>> = { NEW: 0, PREPARING: 1, READY: 2, SERVED: 3 };

export const toKotPub = (kot: IVenueKot) => ({
  id: kot._id.toHexString(),
  venue_id: kot.venue_id.toHexString(),
  order_id: kot.order_id.toHexString(),
  order_no: kot.order_no,
  order_type: kot.order_type,
  table_label: kot.table_label || null,
  station: kot.station,
  kot_no: kot.kot_no,
  lines: kot.lines.map((line) => ({ line_id: line.line_id.toHexString(), name: line.name, size: line.size || null, modifiers: line.modifiers, note: line.note || null, qty: line.qty })),
  note: kot.note || null,
  status: kot.status,
  sent_at: kot.sent_at.toISOString(),
  ready_at: iso(kot.ready_at),
  served_at: iso(kot.served_at),
});

/** The bill's unsent lines, a new ticket id per station. */
function claimUnsent(order: IVenuePosOrder): IPosLine[] | null {
  const unsent = order.lines.filter((line) => !line.kot_id && !line.voided);
  if (unsent.length === 0) return null;
  const ticketOf = new Map<PosStation, Types.ObjectId>();
  return order.lines.map((line) => {
    const plain = plainLine(line);
    if (line.kot_id || line.voided) return plain;
    const ticket = ticketOf.get(line.station) ?? new Types.ObjectId();
    ticketOf.set(line.station, ticket);
    return { ...plain, kot_id: ticket };
  });
}

/** Write every ticket the bill's lines point at that does not exist yet. Answers the ids written now. */
async function writeMissingKots(order: IVenuePosOrder): Promise<Types.ObjectId[]> {
  const byTicket = new Map<string, IPosLine[]>();
  for (const line of order.lines) {
    if (line.kot_id) byTicket.set(line.kot_id.toHexString(), [...(byTicket.get(line.kot_id.toHexString()) ?? []), line]);
  }
  const existing = new Set((await VenueKotModel.find({ _id: { $in: [...byTicket.keys()].map(oid) } }).select('_id').lean()).map((kot) => kot._id.toHexString()));
  const missing = [...byTicket].filter(([ticketId]) => !existing.has(ticketId));
  const written = await inSequence(missing, async ([ticketId, lines]): Promise<Types.ObjectId[]> => {
    try {
      await VenueKotModel.create({
        _id: oid(ticketId),
        venue_id: order.venue_id,
        order_id: order._id,
        order_no: order.order_no,
        order_type: order.type,
        table_label: order.table_label,
        station: lines[0].station,
        kot_no: kotNoOf(await nextVenueNo('pos_kot', order.venue_id)),
        lines: lines.map((line) => ({
          line_id: line._id,
          name: line.name,
          size: line.size,
          modifiers: line.modifiers.map((each) => each.name),
          note: line.note,
          qty: line.qty,
        })),
        note: order.note,
        sent_at: new Date(),
      });
      return [oid(ticketId)];
    } catch (error) {
      // A second send of the same bill wrote it a moment ago.
      if (!isDuplicateKey(error)) throw error;
      return [];
    }
  });
  return written.flat();
}

export const venueKotService = {
  async send(caller: PosCaller, raw: unknown) {
    const input = parseInput(sendSchema, raw);
    const { order } = await orderAndActor(caller, input.order_id, POS_POWER.billing);
    const change = await changeOrder(order._id, input.client_op_id, (current) => {
      if (current.status === 'VOID') fail(POS_ERROR.closed, `Bill ${current.order_no} is void`);
      const lines = claimUnsent(current);
      return lines ? { $set: { lines } } : {};
    });
    const created = await writeMissingKots(change.order);
    const kots = await VenueKotModel.find({ order_id: change.order._id }).sort({ sent_at: 1 });
    if (created.length > 0) logs.server.info(POS_LOG, 'kotSent', { orderNo: change.order.order_no, tickets: created.length });
    return { order: change.order, kots, new_kot_ids: created.map((id) => id.toHexString()) };
  },

  /** The same ticket again, for a printer that jammed. Nothing new is sent to the kitchen. */
  async reprint(caller: PosCaller, kotId: string) {
    const kot = (await VenueKotModel.findById(oid(kotId))) ?? notFound('Ticket');
    await posActor(caller.ctx, kot.venue_id, caller.session, POS_POWER.billing);
    return kot;
  },

  /** Move a ticket forward (NEW → PREPARING → READY → SERVED). Never back; the same step again is a no-op. */
  async setStatus(caller: PosCaller, raw: unknown) {
    const input = parseInput(statusSchema, raw);
    const kot = (await VenueKotModel.findById(oid(input.kot_id))) ?? notFound('Ticket');
    await posActor(caller.ctx, kot.venue_id, caller.session, POS_POWER.kot);
    if (kot.status === input.status) return kot;
    const earlier = POS_KOT_STATUSES.filter((status) => STEP[status] < STEP[input.status]);
    const stamp = { PREPARING: 'preparing_at', READY: 'ready_at', SERVED: 'served_at' } as const;
    const moved = await VenueKotModel.findOneAndUpdate(
      { _id: kot._id, status: { $in: earlier } },
      { $set: { status: input.status, ...(input.status === 'NEW' ? {} : { [stamp[input.status]]: new Date() }) } },
      { new: true }
    );
    return moved ?? fail(POS_ERROR.conflict, 'This ticket has already moved past that step');
  },
};
