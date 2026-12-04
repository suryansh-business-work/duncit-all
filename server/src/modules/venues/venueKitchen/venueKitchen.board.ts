import type { Types } from 'mongoose';
import { getFinanceSettings } from '@modules/finance/finance/finance.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { VenueFoodOrderModel, type IVenueFoodOrder } from '@modules/venues/venueFood/venueFoodOrder.model';
import { advanceFoodOrder } from '@modules/venues/venueFood/venueFoodOrder.service';
import { fail, iso, objectId, rupees } from '@modules/venues/venueFood/venueFoodOrder.shared';
import { logs } from '@observability/log';
import { startOfAppDay } from '@utils/app-time';
import {
  KITCHEN_BOARD_LIMIT,
  KITCHEN_BOARD_STATUSES,
  KITCHEN_LOG,
  VENUE_KITCHEN_POWERS,
  type VenueKitchenPowers,
} from './venueKitchen.constants';
import { openKitchenSession, type KitchenScreen } from './venueKitchen.session';

/**
 * What a signed-in staff screen reads and does: the venue's paid orders still
 * with the kitchen, shaped for its role (no money or phone numbers for the
 * chef and the kitchen TV), and the one step its role may take an order to.
 */

/** An order as a screen of `powers` sees it — what the role may not see comes back null. */
export function toKitchenOrderPub(order: IVenueFoodOrder, powers: VenueKitchenPowers) {
  return {
    id: order._id.toHexString(),
    order_no: order.order_no,
    status: order.status,
    table_label: order.table_label ?? '',
    note: order.note ?? '',
    customer_name: order.customer_name,
    customer_phone: powers.seesPhone ? order.customer_phone : null,
    items: (order.lines ?? []).map((line) => ({
      name: line.name,
      diet: line.diet,
      quantity: line.quantity,
      line_total: powers.seesMoney ? rupees(line.line_paise) : null,
    })),
    total: powers.seesMoney ? rupees(order.total_paise) : null,
    currency_symbol: order.currency_symbol ?? '',
    paid_at: iso(order.paid_at),
    created_at: order.created_at.toISOString(),
  };
}

/**
 * How far before today an order paid today can have been placed. A checkout is
 * paid within the hour or never; the bound only lets the read use the venue's
 * created_at index instead of walking every order the venue ever had.
 */
const PAID_TODAY_PLACED_WITHIN_MS = 2 * 24 * 60 * 60 * 1000;

/** Today's paid orders in the admin's zone: how many, how many served, and the sales without the cancelled ones. */
async function todayAt(venueId: Types.ObjectId) {
  const start = startOfAppDay();
  const finance = await getFinanceSettings();
  const [row] = await VenueFoodOrderModel.aggregate<{ orders: number; served: number; revenue_paise: number }>([
    {
      $match: {
        venue_id: venueId,
        created_at: { $gte: new Date(start.getTime() - PAID_TODAY_PLACED_WITHIN_MS) },
        paid_at: { $gte: start },
      },
    },
    {
      $group: {
        _id: null,
        orders: { $sum: 1 },
        served: { $sum: { $cond: [{ $eq: ['$status', 'SERVED'] }, 1, 0] } },
        revenue_paise: { $sum: { $cond: [{ $eq: ['$status', 'CANCELLED'] }, 0, '$total_paise'] } },
      },
    },
  ]);
  return {
    orders: row?.orders ?? 0,
    served: row?.served ?? 0,
    revenue: rupees(row?.revenue_paise ?? 0),
    currency_symbol: finance.currency_symbol,
  };
}

async function boardFor(screen: KitchenScreen) {
  const powers = VENUE_KITCHEN_POWERS[screen.role];
  const [venue, orders, today] = await Promise.all([
    VenueModel.findById(screen.venueId).select('venue_name').lean(),
    VenueFoodOrderModel.find({
      venue_id: screen.venueId,
      payment_status: 'PAID',
      status: { $in: KITCHEN_BOARD_STATUSES },
    })
      .sort({ created_at: 1 })
      .limit(KITCHEN_BOARD_LIMIT),
    powers.seesToday ? todayAt(screen.venueId) : Promise.resolve(null),
  ]);
  return {
    venue_name: venue?.venue_name ?? '',
    role: screen.role,
    server_time: new Date().toISOString(),
    orders: orders.map((order) => toKitchenOrderPub(order, powers)),
    // The screen's buttons follow this, so the role table lives here alone.
    moves_to: powers.movesTo,
    today,
  };
}

export const venueKitchenBoardService = {
  /** The live board of the screen a session opens. */
  async board(session: unknown) {
    return boardFor(await openKitchenSession(session));
  },

  /**
   * Take one of the screen's venue's orders a step forward. The role decides
   * which steps it may take; the move itself is the owner board's own write
   * (`advanceFoodOrder`), so the path, the payment check and the guest's
   * message are the same whoever moves it.
   */
  async move(session: unknown, orderId: string, status: string) {
    const screen = await openKitchenSession(session);
    const powers = VENUE_KITCHEN_POWERS[screen.role];
    const order = await VenueFoodOrderModel.findById(objectId(orderId, 'Invalid order id'));
    // Another venue's order reads as not found: a screen learns nothing about anybody else's orders.
    if (!order || !order.venue_id.equals(screen.venueId)) return fail('NOT_FOUND', 'Order not found');
    if (!(powers.movesTo as readonly string[]).includes(status)) {
      return fail('FORBIDDEN', 'This screen cannot move an order to that step');
    }
    const moved = await advanceFoodOrder(order, status);
    logs.server.info(KITCHEN_LOG, 'move', {
      orderNo: moved.order_no,
      status,
      role: screen.role,
      venueId: screen.venueId.toHexString(),
    });
    return toKitchenOrderPub(moved, powers);
  },
};
