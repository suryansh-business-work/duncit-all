import { z } from 'zod';
import { idField, parseInput } from '@modules/venues/venueDevice/venueSmart.shared';
import { POS_LIMITS, POS_POWER } from './venuePos.constants';
import { oid, posActor } from './venuePos.shared';
import { VenuePosEventModel, type IVenuePosEvent } from './venuePosEvent.model';
import { VenuePosOrderModel } from './venuePosOrder.model';
import type { PosCaller } from './venuePosOrder.service';
import { VenueStaffModel } from './venueStaff.model';

/**
 * The counter's activity log, read for the person who manages the venue: the
 * audit trail every POS service already writes (recordPosEvent), newest first,
 * with the bill number and the approving manager's name looked up. Only those
 * named fields leave the server, never the row's raw `data`.
 */

const listSchema = z.object({
  venue_id: idField('Choose a valid venue'),
  limit: z.number().int().min(1).max(POS_LIMITS.pageSizeMax).nullish(),
});

/** The money a row is about, under the key its writer used: the payment or refund, else the bill, else the opening cash. */
const AMOUNT_KEYS = ['amount_paise', 'total_paise', 'opening_cash_paise'] as const;

function amountOf(data: IVenuePosEvent['data']): number | null {
  const key = AMOUNT_KEYS.find((each) => typeof data[each] === 'number');
  return key ? (data[key] as number) : null;
}

export const venuePosEventsService = {
  async list(caller: PosCaller, raw: unknown) {
    const input = parseInput(listSchema, raw);
    const actor = await posActor(caller.ctx, input.venue_id, caller.session, POS_POWER.manage);
    const venueId = oid(actor.venueId);
    const events = await VenuePosEventModel.find({ venue_id: venueId })
      .sort({ created_at: -1, _id: -1 })
      .limit(input.limit ?? 50);
    const orderIds = events.flatMap((event) => (event.order_id ? [event.order_id] : []));
    const staffIds = events.flatMap((event) => (event.actor.approved_by_staff_id ? [oid(event.actor.approved_by_staff_id)] : []));
    const [orders, staff] = await Promise.all([
      VenuePosOrderModel.find({ _id: { $in: orderIds }, venue_id: venueId }).select('order_no').lean(),
      VenueStaffModel.find({ _id: { $in: staffIds }, venue_id: venueId }).select('name').lean(),
    ]);
    const orderNos = new Map(orders.map((order) => [order._id.toHexString(), order.order_no]));
    const names = new Map(staff.map((each) => [each._id.toHexString(), each.name]));
    return events.map((event) => ({
      id: event._id.toHexString(),
      type: event.type,
      actor: event.actor.label,
      approved_by: names.get(event.actor.approved_by_staff_id) ?? null,
      order_no: (event.order_id && orderNos.get(event.order_id.toHexString())) ?? null,
      amount_paise: amountOf(event.data),
      created_at: event.created_at.toISOString(),
    }));
  },
};
