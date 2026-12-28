import { Types } from 'mongoose';
import { z } from 'zod';
import type { GraphQLContext } from '@context';
import { requireVenueActor } from '@modules/venues/venueDevice/venueDevice.actor';
import { badInputField, idField, parseInput } from '@modules/venues/venueDevice/venueSmart.shared';
import { VenueFoodOrderModel } from '@modules/venues/venueFood/venueFoodOrder.model';
import { CLEANING_LOOKBACK_HOURS } from '@modules/venues/venueTable/venueTable.constants';
import { VenueTableModel, type IVenueTable } from '@modules/venues/venueTable/venueTable.model';
import { applyTableStatus, raiseStaffTask } from '@modules/venues/venueTable/venueTable.status';
import { VenueTableEventModel } from '@modules/venues/venueTable/venueTableEvent.model';
import { logs } from '@observability/log';
import { CAMERA_LOG, OCCUPANCY_BATCH_MAX } from './venueCamera.constants';
import { reportedAt, reportingSource } from './venueCamera.reporting';
import { rangeSchema } from './venueFootfall.service';

/**
 * Table occupancy from a table camera. The camera only ever moves a table
 * between AVAILABLE and IN_USE: a table staff set to CLEANING or RESERVED is
 * left alone, and a report older than the table's last change is ignored —
 * which also makes a replayed report harmless. No order or payment is read
 * for writing; a table whose AI switch is off is never moved; a vacated table with a paid order raises one cleaning task.
 */

type Session = string | null | undefined;

const updatesSchema = z
  .array(z.object({ table_id: idField('Choose a table'), occupied: z.boolean({ error: 'Say whether the table is occupied' }), at: reportedAt('a table change') }))
  .min(1, { error: 'Send at least one table' })
  .max(OCCUPANCY_BATCH_MAX, { error: `Send at most ${OCCUPANCY_BATCH_MAX} tables at once` });

type Outcome = 'APPLIED' | 'UNCHANGED' | 'STALE' | 'STAFF_HOLD' | 'NOT_FOUND';

/** A paid food order at the table since it was taken (or in the last hours, when that is not known). Read only. */
async function hadPaidOrder(table: Pick<IVenueTable, 'venue_id' | 'label'>, since: Date) {
  return Boolean(
    await VenueFoodOrderModel.exists({
      venue_id: table.venue_id,
      table_label: table.label,
      created_at: { $gte: since },
      payment_status: { $in: ['PAID', 'REFUND_PENDING', 'REFUNDED'] },
    })
  );
}

async function applyOne(table: IVenueTable, occupied: boolean, at: Date, label: string): Promise<Outcome> {
  if (at < table.status_changed_at) return 'STALE';
  if (!table.ai_status_enabled) return 'STAFF_HOLD';
  if (table.status === 'CLEANING' || table.status === 'RESERVED') return 'STAFF_HOLD';
  const target = occupied ? 'IN_USE' : 'AVAILABLE';
  if (table.status === target) return 'UNCHANGED';
  const since = table.occupied_since ?? new Date(at.getTime() - CLEANING_LOOKBACK_HOURS * 3_600_000);
  const moved = await applyTableStatus(table, { to: target, source: 'CAMERA', actorLabel: label, at, kind: occupied ? 'SEAT_OCCUPIED' : 'SEAT_VACANT' });
  if (!moved) return 'STALE';
  if (!occupied && table.automations.request_cleaning && (await hadPaidOrder(table, since))) {
    await raiseStaffTask(table, 'CLEAN_TABLE', 'CAMERA');
  }
  return 'APPLIED';
}

export const venueOccupancyService = {
  /** A table camera's occupancy changes. Answers what happened to each. */
  async report(session: Session, sourceRaw: unknown, updatesRaw: unknown) {
    const updates = parseInput(updatesSchema, updatesRaw);
    const { source, actor } = await reportingSource(session, sourceRaw, 'TABLES');
    const watched = new Set(source.table_zones.map((zone) => zone.table_id.toHexString()));
    const stray = updates.find((update) => !watched.has(update.table_id));
    if (stray) return badInputField('updates', 'This camera does not watch that table');
    const ordered = [...updates].sort((a, b) => a.at.getTime() - b.at.getTime());
    const results: { table_id: string; outcome: Outcome; status: string | null }[] = [];
    for (const update of ordered) {
      const table = await VenueTableModel.findOne({ _id: new Types.ObjectId(update.table_id), venue_id: source.venue_id, active: true });
      const outcome = table ? await applyOne(table, update.occupied, update.at, actor.label) : 'NOT_FOUND';
      const current = table ? await VenueTableModel.findById(table._id).select('status').lean() : null;
      results.push({ table_id: update.table_id, outcome, status: current?.status ?? null });
    }
    logs.server.info(CAMERA_LOG, 'occupancy', { venueId: actor.venueId, sourceId: source._id.toHexString(), updates: updates.length });
    return results;
  },

  /** Average stay, how many stays ended in the range, and how many tables are in use now. */
  async floorStats(ctx: GraphQLContext, input: { venue_id: unknown; from: unknown; to: unknown }, session: Session) {
    const range = parseInput(rangeSchema, input);
    const actor = await requireVenueActor(ctx, range.venue_id, session, 'VIEW_INSIGHTS');
    const venueId = new Types.ObjectId(actor.venueId);
    const [stays, inUse, total] = await Promise.all([
      VenueTableEventModel.aggregate<{ average: number; visits: number }>([
        { $match: { venue_id: venueId, at: { $gte: range.from, $lt: range.to }, stay_minutes: { $ne: null } } },
        { $group: { _id: null, average: { $avg: '$stay_minutes' }, visits: { $sum: 1 } } },
      ]),
      VenueTableModel.countDocuments({ venue_id: venueId, active: true, status: 'IN_USE' }),
      VenueTableModel.countDocuments({ venue_id: venueId, active: true }),
    ]);
    const [row] = stays;
    return {
      average_stay_minutes: row ? Math.round(row.average) : null,
      visits: row ? row.visits : 0,
      tables_in_use: inUse,
      total_tables: total,
    };
  },
};
