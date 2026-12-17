import { VenueFoodOrderModel } from '@modules/venues/venueFood/venueFoodOrder.model';
import { TABLE_HISTORY_LIMIT, TABLE_HISTORY_ORDERS, type TableHistoryKind } from './venueTable.constants';
import type { IVenueTable } from './venueTable.model';
import { VenueTableEventModel } from './venueTableEvent.model';

/**
 * A table's recent history, newest first: its own stored rows, plus the food
 * orders placed at its label (read from the orders, never copied, so the
 * order flow writes nothing new for this).
 */
export interface TableHistoryRow {
  kind: TableHistoryKind;
  at: string;
  from_status: string | null;
  to_status: string | null;
  source: string;
  actor_label: string;
  stay_minutes: number | null;
  order_no: string | null;
}

const PAID = ['PAID', 'REFUND_PENDING', 'REFUNDED'];

export async function tableHistory(table: Pick<IVenueTable, '_id' | 'venue_id' | 'label'>): Promise<TableHistoryRow[]> {
  const [events, orders] = await Promise.all([
    VenueTableEventModel.find({ table_id: table._id }).sort({ at: -1 }).limit(TABLE_HISTORY_LIMIT).lean(),
    VenueFoodOrderModel.find({ venue_id: table.venue_id, table_label: table.label })
      .sort({ created_at: -1 })
      .limit(TABLE_HISTORY_ORDERS)
      .select('order_no created_at paid_at payment_status')
      .lean(),
  ]);
  const rows: TableHistoryRow[] = events.map((event) => ({
    kind: event.kind,
    at: event.at.toISOString(),
    from_status: event.from_status,
    to_status: event.to_status,
    source: event.source,
    actor_label: event.actor_label,
    stay_minutes: event.stay_minutes,
    order_no: null,
  }));
  for (const order of orders) {
    const base = { from_status: null, to_status: null, source: 'ORDER', actor_label: '', stay_minutes: null, order_no: order.order_no };
    rows.push({ ...base, kind: 'ORDER_PLACED', at: order.created_at.toISOString() });
    if (order.paid_at && PAID.includes(order.payment_status)) rows.push({ ...base, kind: 'ORDER_PAID', at: order.paid_at.toISOString() });
  }
  return rows.sort((a, b) => b.at.localeCompare(a.at)).slice(0, TABLE_HISTORY_LIMIT);
}
