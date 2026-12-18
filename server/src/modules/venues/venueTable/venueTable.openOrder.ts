import type { VenueActor } from '@modules/venues/venueDevice/venueDevice.actor';
import { deviceRoleCan } from '@modules/venues/venueDevice/venueDevice.constants';
import { VenuePosOrderModel } from '@modules/venues/venuePos/venuePosOrder.model';
import type { IVenueTable } from './venueTable.model';

/**
 * The counter bill still open at a table, for its page's "View order": the
 * newest one open or held. A device that does not bill (a kitchen screen) sees
 * the table but not its bill.
 */
export async function openTableOrder(table: Pick<IVenueTable, '_id' | 'venue_id'>, actor: Pick<VenueActor, 'role'>) {
  if (actor.role !== 'OWNER' && !deviceRoleCan(actor.role, 'BILLING')) return null;
  const order = await VenuePosOrderModel.findOne({ table_id: table._id, venue_id: table.venue_id, status: { $in: ['OPEN', 'HELD'] } })
    .sort({ created_at: -1, _id: -1 })
    .select('order_no status total_paise')
    .lean();
  return order ? { id: order._id.toHexString(), order_no: order.order_no, status: order.status, total_paise: order.total_paise } : null;
}
