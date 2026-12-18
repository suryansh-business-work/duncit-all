import type { Types } from 'mongoose';
import { VenueFoodOrderModel, type FoodOrderStatus, type IVenueFoodOrder } from '@modules/venues/venueFood/venueFoodOrder.model';
import { KITCHEN_BOARD_LIMIT, KITCHEN_BOARD_STATUSES } from '@modules/venues/venueKitchen/venueKitchen.constants';
import { startOfAppDay } from '@utils/app-time';
import { POS_POWER, type PosKotStatus } from './venuePos.constants';
import { oid, posActor } from './venuePos.shared';
import { VenueKotModel, type IVenueKot } from './venueKot.model';
import type { PosCaller } from './venuePosOrder.service';

/**
 * The venue's one Orders board: the guests' QR food orders and the counter's
 * kitchen tickets side by side. QR orders are read here and never written —
 * they keep moving on the kitchen screen and the owner board, as before; a
 * ticket moves with setVenueKotStatus. Tabs: Active (new and preparing),
 * Ready, and Served today.
 */

/** A paid order is never CANCELLED (cancelling moves its payment to REFUND_PENDING); the guard below keeps the type honest. */
type BoardFoodStatus = Exclude<FoodOrderStatus, 'CANCELLED'>;
type BoardFoodOrder = IVenueFoodOrder & { status: BoardFoodStatus };

const QR_STEP: Readonly<Record<BoardFoodStatus, PosKotStatus>> = {
  PLACED: 'NEW',
  ACCEPTED: 'NEW',
  PREPARING: 'PREPARING',
  READY: 'READY',
  SERVED: 'SERVED',
};

const onBoard = <T extends IVenueFoodOrder>(order: T): order is T & BoardFoodOrder => order.status !== 'CANCELLED';

export interface BoardCard {
  id: string;
  source: 'QR' | 'POS';
  title: string;
  order_id: string;
  order_no: string;
  order_type: string | null;
  table_label: string | null;
  station: string | null;
  status: PosKotStatus;
  lines: { name: string; size: string | null; modifiers: string[]; note: string | null; qty: number }[];
  /** The whole order's note for the kitchen; a QR order has none. */
  note: string | null;
  placed_at: string;
  age_seconds: number;
  /** A ticket moves from here; a QR order moves on the kitchen screen. */
  movable: boolean;
}

const ageOf = (from: Date, now: number) => Math.max(0, Math.floor((now - from.getTime()) / 1000));

const qrCard = (order: BoardFoodOrder, now: number): BoardCard => {
  const status = QR_STEP[order.status];
  const placed = order.paid_at ?? order.created_at;
  return {
    id: order._id.toHexString(),
    source: 'QR',
    title: order.order_no,
    order_id: order._id.toHexString(),
    order_no: order.order_no,
    order_type: null,
    table_label: order.table_label || null,
    station: null,
    status,
    lines: order.lines.map((line) => ({ name: line.name, size: null, modifiers: [], note: null, qty: line.quantity })),
    note: null,
    placed_at: placed.toISOString(),
    age_seconds: ageOf(placed, now),
    movable: false,
  };
};

const kotCard = (kot: IVenueKot, now: number): BoardCard => ({
  id: kot._id.toHexString(),
  source: 'POS',
  title: kot.kot_no,
  order_id: kot.order_id.toHexString(),
  order_no: kot.order_no,
  order_type: kot.order_type,
  table_label: kot.table_label || null,
  station: kot.station,
  status: kot.status,
  lines: kot.lines.map((line) => ({ name: line.name, size: line.size || null, modifiers: line.modifiers, note: line.note || null, qty: line.qty })),
  note: kot.note || null,
  placed_at: kot.sent_at.toISOString(),
  age_seconds: ageOf(kot.sent_at, now),
  movable: true,
});

async function boardRows(venueId: Types.ObjectId, dayStart: Date) {
  return Promise.all([
    VenueFoodOrderModel.find({
      venue_id: venueId,
      payment_status: 'PAID',
      $or: [{ status: { $in: KITCHEN_BOARD_STATUSES } }, { status: 'SERVED', created_at: { $gte: dayStart } }],
    })
      .sort({ created_at: 1 })
      .limit(KITCHEN_BOARD_LIMIT * 2),
    VenueKotModel.find({
      venue_id: venueId,
      $or: [{ status: { $in: ['NEW', 'PREPARING', 'READY'] } }, { status: 'SERVED', sent_at: { $gte: dayStart } }],
    })
      .sort({ sent_at: 1 })
      .limit(KITCHEN_BOARD_LIMIT * 2),
  ]);
}

export const venuePosBoardService = {
  async board(caller: PosCaller, venueIdRaw: string) {
    const actor = await posActor(caller.ctx, venueIdRaw, caller.session, POS_POWER.board);
    const now = Date.now();
    const [orders, kots] = await boardRows(oid(actor.venueId), startOfAppDay(new Date(now)));
    const cards = [...orders.filter(onBoard).map((order) => qrCard(order, now)), ...kots.map((kot) => kotCard(kot, now))].sort((a, b) => b.age_seconds - a.age_seconds);
    const active = cards.filter((card) => card.status === 'NEW' || card.status === 'PREPARING');
    return {
      cards,
      counts: {
        active: active.length,
        ready: cards.filter((card) => card.status === 'READY').length,
        served: cards.filter((card) => card.status === 'SERVED').length,
      },
      oldest_active_seconds: active[0]?.age_seconds ?? null,
    };
  },
};
