import { Types } from 'mongoose';
import { z } from 'zod';
import type { GraphQLContext } from '@context';
import { requireVenueActor } from '@modules/venues/venueDevice/venueDevice.actor';
import { idField, parseInput } from '@modules/venues/venueDevice/venueSmart.shared';
import { fail } from '@modules/venues/venueFood/venueFoodOrder.shared';
import { logs } from '@observability/log';
import { startOfAppDay } from '@utils/app-time';
import { STAFF_TASK_LIST_LIMIT, STAFF_TASK_STATUSES, TABLE_LOG } from './venueTable.constants';
import { VenueStaffTaskModel } from './venueStaffTask.model';
import { VenueTableModel } from './venueTable.model';
import { toTaskPub } from './venueTable.pub';
import { applyTableStatus, recordTableEventOnce } from './venueTable.status';

/**
 * The staff's to-do list: guest calls and tables to clear. Taking a task and
 * finishing it are single guarded writes, so two people tapping at once never
 * both get it. Needs STAFF_TASKS.
 */

type Session = string | null | undefined;

const taskIdSchema = idField('Choose a task');
const statusFilter = z.enum(STAFF_TASK_STATUSES, { error: 'Choose a task status' }).nullish();

async function taskFor(ctx: GraphQLContext, idRaw: unknown, session: Session) {
  const id = parseInput(taskIdSchema, idRaw);
  const task = await VenueStaffTaskModel.findById(new Types.ObjectId(id));
  if (!task) return fail('NOT_FOUND', 'Task not found');
  const actor = await requireVenueActor(ctx, task.venue_id, session, 'STAFF_TASKS');
  return { task, actor };
}

const taken = (status: string): never =>
  fail('CONFLICT', status === 'DONE' ? 'This task is already done' : 'Someone else has already taken this task');

/** A finished cleaning task frees the table — unless staff have reserved it meanwhile. Orders are untouched. */
async function freeCleanedTable(tableId: Types.ObjectId, label: string) {
  const table = await VenueTableModel.findOne({ _id: tableId, active: true, status: { $in: ['CLEANING', 'IN_USE'] } });
  if (!table) return;
  await applyTableStatus(table, { to: 'AVAILABLE', source: 'STAFF', actorLabel: label, at: new Date(), kind: 'STATUS_CHANGED' });
}

export const venueStaffTaskService = {
  /** Open and taken tasks by default (oldest first), or one status; with today's counts. */
  async list(ctx: GraphQLContext, venueIdRaw: unknown, statusRaw: unknown, session: Session) {
    const venueId = parseInput(idField('Choose a venue'), venueIdRaw);
    const status = parseInput(statusFilter, statusRaw);
    const actor = await requireVenueActor(ctx, venueId, session, 'STAFF_TASKS');
    const venue = new Types.ObjectId(actor.venueId);
    const statuses = status ? [status] : ['OPEN', 'ACCEPTED'];
    const [rows, open, accepted, doneToday] = await Promise.all([
      VenueStaffTaskModel.find({ venue_id: venue, status: { $in: statuses } })
        .sort({ created_at: status === 'DONE' ? -1 : 1 })
        .limit(STAFF_TASK_LIST_LIMIT)
        .lean(),
      VenueStaffTaskModel.countDocuments({ venue_id: venue, status: 'OPEN' }),
      VenueStaffTaskModel.countDocuments({ venue_id: venue, status: 'ACCEPTED' }),
      VenueStaffTaskModel.countDocuments({ venue_id: venue, done_at: { $gte: startOfAppDay() } }),
    ]);
    return { tasks: rows.map(toTaskPub), counts: { open, accepted, done_today: doneToday } };
  },

  async accept(ctx: GraphQLContext, idRaw: unknown, session: Session) {
    const { task, actor } = await taskFor(ctx, idRaw, session);
    const updated = await VenueStaffTaskModel.findOneAndUpdate(
      { _id: task._id, status: 'OPEN' },
      { $set: { status: 'ACCEPTED', accepted_by: actor.label, accepted_at: new Date() } },
      { new: true }
    );
    if (!updated) return taken(task.status);
    logs.server.info(TABLE_LOG, 'task-accepted', { venueId: actor.venueId, taskId: task._id.toHexString(), by: actor.kind });
    return toTaskPub(updated);
  },

  /** Finish a task. Finishing a cleaning task sets its table AVAILABLE. */
  async complete(ctx: GraphQLContext, idRaw: unknown, session: Session) {
    const { task, actor } = await taskFor(ctx, idRaw, session);
    const updated = await VenueStaffTaskModel.findOneAndUpdate(
      { _id: task._id, open: true },
      { $set: { status: 'DONE', open: false, done_by: actor.label, done_at: new Date() } },
      { new: true }
    );
    if (!updated) return taken('DONE');
    await recordTableEventOnce({
      venue_id: updated.venue_id,
      table_id: updated.table_id,
      kind: 'TASK_DONE',
      source: 'STAFF',
      actor_label: actor.label,
      dedupe_key: `done:${updated._id.toHexString()}`,
      at: new Date(),
    });
    if (updated.kind === 'CLEAN_TABLE') await freeCleanedTable(updated.table_id, actor.label);
    logs.server.info(TABLE_LOG, 'task-done', { venueId: actor.venueId, taskId: task._id.toHexString(), kind: updated.kind, by: actor.kind });
    return toTaskPub(updated);
  },
};
