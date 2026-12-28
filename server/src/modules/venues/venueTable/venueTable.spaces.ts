import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { totalCapacity, type IVenueCapacityItem } from '@modules/venues/venue/venue.capacity';
import { VenueModel, type IVenue } from '@modules/venues/venue/venue.model';
import { isDuplicateKey } from '@modules/venues/venueDevice/venueSmart.shared';
import { TABLE_LOG } from './venueTable.constants';
import { VenueTableModel, newQrToken, type IVenueTable } from './venueTable.model';

/**
 * A space of kind "Table" and a table on the floor plan are one thing, edited
 * from two pages. Saving the spaces adds or updates the table here; saving the
 * table updates its space (`syncSpaceFromTable`).
 */

const unchanged = (item: IVenueCapacityItem, was: IVenueCapacityItem | undefined) =>
  Boolean(was) && was?.label === item.label && was.capacity === item.capacity && was.ai_enabled === item.ai_enabled;

/** The live table a space is: the linked one, otherwise one already on the floor plan under that name. */
async function tableOf(venueId: Types.ObjectId, item: IVenueCapacityItem): Promise<IVenueTable | null> {
  const linked = item.table_id ? await VenueTableModel.findOne({ _id: item.table_id, venue_id: venueId, active: true }) : null;
  return linked ?? VenueTableModel.findOne({ venue_id: venueId, label_key: item.label.toLowerCase(), active: true });
}

async function saveTable(venueId: Types.ObjectId, item: IVenueCapacityItem): Promise<Types.ObjectId> {
  const fields = { label: item.label, label_key: item.label.toLowerCase(), seats: item.capacity, ai_status_enabled: item.ai_enabled !== false };
  try {
    const table = await tableOf(venueId, item);
    if (table) {
      table.set(fields);
      await table.save();
      return table._id;
    }
    const added = await VenueTableModel.create({ ...fields, venue_id: venueId, qr_token: newQrToken() });
    logs.server.info(TABLE_LOG, 'table-added', { venueId: String(venueId), tableId: String(added._id), by: 'SPACES' });
    return added._id;
  } catch (error) {
    if (isDuplicateKey(error)) {
      throw new GraphQLError(`There is already a table called ${item.label}`, { extensions: { code: 'BAD_USER_INPUT' } });
    }
    throw error;
  }
}

/**
 * Put a venue's table spaces on its floor plan and link each to its table.
 * A space nobody changed is left alone, so a table taken off the floor plan is
 * not brought back by an unrelated save. A space that is removed keeps its
 * table: the table holds orders, history and a printed QR.
 */
export async function linkTableSpaces(venueId: Types.ObjectId, items: readonly IVenueCapacityItem[], stored: readonly IVenueCapacityItem[] = []): Promise<IVenueCapacityItem[]> {
  const linked: IVenueCapacityItem[] = [];
  // One at a time: a rename frees its old name for the next space.
  for (const item of items) {
    const was = item.table_id ? stored.find((row) => String(row.table_id) === String(item.table_id)) : undefined;
    const skip = item.kind !== 'TABLE' || unchanged(item, was);
    linked.push(skip ? item : { ...item, table_id: await saveTable(venueId, item) });
  }
  return linked;
}

/** A table renamed or resized on the floor plan: its space, and the venue's total, follow. */
export async function syncSpaceFromTable(table: Pick<IVenueTable, '_id' | 'venue_id' | 'label' | 'seats'>): Promise<void> {
  const venue: IVenue | null = await VenueModel.findOne({ _id: table.venue_id, 'capacity_items.table_id': table._id });
  if (!venue) return;
  for (const space of venue.capacity_items) {
    if (String(space.table_id) !== String(table._id)) continue;
    space.label = table.label;
    space.capacity = table.seats;
  }
  venue.capacity = totalCapacity(venue.capacity_items);
  await venue.save();
}
