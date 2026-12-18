import type { Types } from 'mongoose';
import { logs } from '@observability/log';
import { isDuplicateKey } from '@modules/venues/venueDevice/venueSmart.shared';
import { TABLE_LOG, type StaffTaskKind, type StaffTaskSource, type TableEventKind, type TableStatus, type TableStatusSource } from './venueTable.constants';
import { VenueStaffTaskModel, type IVenueStaffTask } from './venueStaffTask.model';
import { VenueTableModel, type IVenueTable } from './venueTable.model';
import { VenueTableEventModel } from './venueTableEvent.model';

/**
 * The two writes tables, tasks and cameras all make: moving a table's seating
 * status (with its history row), and raising a staff task once. Neither ever
 * reads or writes an order or a payment.
 */

export interface StatusChange {
  to: TableStatus;
  source: TableStatusSource;
  actorLabel: string;
  /** When it happened: a camera's own timestamp, else now. */
  at: Date;
  /** The history row's kind; STATUS_CHANGED unless a camera saw seats fill or empty. */
  kind: TableEventKind;
}

type TableRow = Pick<IVenueTable, '_id' | 'venue_id' | 'status' | 'occupied_since'>;

const minutesBetween = (from: Date, to: Date) => Math.max(0, Math.round((to.getTime() - from.getTime()) / 60_000));

/**
 * Move a table from the status it was read with to `change.to`, in one
 * guarded write: if someone else moved it first, nothing is written and null
 * comes back. Leaving IN_USE records how long the stay was.
 */
export async function applyTableStatus(table: TableRow, change: StatusChange): Promise<IVenueTable | null> {
  const stayMinutes = table.status === 'IN_USE' && table.occupied_since ? minutesBetween(table.occupied_since, change.at) : null;
  const updated = await VenueTableModel.findOneAndUpdate(
    { _id: table._id, status: table.status, active: true },
    {
      $set: {
        status: change.to,
        status_changed_at: change.at,
        status_source: change.source,
        occupied_since: change.to === 'IN_USE' ? change.at : null,
      },
    },
    { new: true }
  );
  if (!updated) return null;
  await VenueTableEventModel.create({
    venue_id: table.venue_id,
    table_id: table._id,
    kind: change.kind,
    from_status: table.status,
    to_status: change.to,
    source: change.source,
    actor_label: change.actorLabel,
    stay_minutes: stayMinutes,
    at: change.at,
  });
  return updated;
}

/** A history row that must exist once only; a second write of the same key is quietly the same row. */
export async function recordTableEventOnce(row: {
  venue_id: Types.ObjectId;
  table_id: Types.ObjectId;
  kind: TableEventKind;
  source: string;
  actor_label: string;
  dedupe_key: string;
  at: Date;
}): Promise<boolean> {
  try {
    await VenueTableEventModel.create(row);
    return true;
  } catch (error) {
    if (isDuplicateKey(error)) return false;
    throw error;
  }
}

/** Raise a task for a table, or answer the one already open for it. */
export async function raiseStaffTask(
  table: Pick<IVenueTable, '_id' | 'venue_id' | 'label'>,
  kind: StaffTaskKind,
  source: StaffTaskSource
): Promise<{ task: IVenueStaffTask; created: boolean }> {
  try {
    const task = await VenueStaffTaskModel.create({ venue_id: table.venue_id, table_id: table._id, table_label: table.label, kind, source });
    logs.server.info(TABLE_LOG, 'task-raised', { venueId: table.venue_id.toHexString(), kind, source });
    return { task, created: true };
  } catch (error) {
    if (!isDuplicateKey(error)) throw error;
    const open = await VenueStaffTaskModel.findOne({ table_id: table._id, kind, open: true });
    if (!open) throw error;
    return { task: open, created: false };
  }
}
