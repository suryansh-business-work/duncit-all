import type { Types, UpdateQuery } from 'mongoose';
import { POS_ERROR, POS_LIMITS, POS_LIVE_STATUSES } from './venuePos.constants';
import { conflict, fail, notFound } from './venuePos.shared';
import { VenuePosOrderModel, type IVenuePosOrder } from './venuePosOrder.model';

/**
 * Every change to a bill is one guarded write: planned on the bill as read,
 * applied only while `version` is still that bill's version, with the client's
 * operation id pushed into `ops` in the same write. So:
 *  - a retried request (same op id) finds its id in `ops` and replays — it never applies twice;
 *  - two tills changing one bill at once: one write matches, the other re-reads
 *    and plans again on the new bill (and is refused if the plan no longer holds).
 */

const ATTEMPTS = 3;

export interface OrderChange {
  order: IVenuePosOrder;
  /** False for a replay: the op id was already applied, nothing was written. */
  applied: boolean;
  /** The bill as it was planned on, for the caller's audit line. */
  before: IVenuePosOrder | null;
}

type Plan = (order: IVenuePosOrder) => UpdateQuery<IVenuePosOrder> | Promise<UpdateQuery<IVenuePosOrder>>;

export async function loadOrder(orderId: Types.ObjectId): Promise<IVenuePosOrder> {
  return (await VenuePosOrderModel.findById(orderId)) ?? notFound('Bill');
}

export const isLive = (order: Pick<IVenuePosOrder, 'status'>) => POS_LIVE_STATUSES.includes(order.status);

export function assertLive(order: Pick<IVenuePosOrder, 'status' | 'order_no'>): void {
  if (!isLive(order)) fail(POS_ERROR.closed, `Bill ${order.order_no} is ${order.status.toLowerCase()} and can no longer change`);
}

export async function changeOrder(orderId: Types.ObjectId, opId: string, plan: Plan): Promise<OrderChange> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    const order = await loadOrder(orderId);
    if (order.ops.includes(opId)) return { order, applied: false, before: null };
    const update = await plan(order);
    const written = await VenuePosOrderModel.findOneAndUpdate(
      { _id: order._id, version: order.version },
      {
        ...update,
        $inc: { ...(update.$inc ?? {}), version: 1 },
        $push: { ...(update.$push ?? {}), ops: { $each: [opId], $slice: -POS_LIMITS.opsKept } },
      },
      { new: true }
    );
    if (written) return { order: written, applied: true, before: order };
  }
  return conflict();
}
