import { Types } from 'mongoose';
import { z } from 'zod';
import type { GraphQLContext } from '@context';
import { requireVenueActor } from '@modules/venues/venueDevice/venueDevice.actor';
import { idField, isDuplicateKey, parseInput, recordSmartAudit } from '@modules/venues/venueDevice/venueSmart.shared';
import { fail } from '@modules/venues/venueFood/venueFoodOrder.shared';
import { logs } from '@observability/log';
import {
  TABLE_LABEL_MAX,
  TABLE_LABEL_PATTERN,
  TABLE_LIST_LIMIT,
  TABLE_SEATS_MAX,
  TABLE_SEATS_MIN,
  TABLE_SORT_MAX,
  TABLE_STATUSES,
  TABLE_TEXT_MAX,
  TABLE_LOG,
  type StaffTaskKind,
} from './venueTable.constants';
import { tableHistory } from './venueTable.history';
import { VenueTableModel, newQrToken } from './venueTable.model';
import { openTableOrder } from './venueTable.openOrder';
import { toTablePub } from './venueTable.pub';
import { syncSpaceFromTable } from './venueTable.spaces';
import { applyTableStatus } from './venueTable.status';
import { VenueStaffTaskModel } from './venueStaffTask.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { publicPageService } from '@modules/venues/publicPage/publicPage.service';

/**
 * The floor plan: a venue's tables, their seating status, and the QR each
 * table's sticker carries. Managing tables needs MANAGE_TABLES; reading them
 * VIEW_TABLES; moving a table's status SET_TABLE_STATUS.
 */

type Session = string | null | undefined;

const text = (label: string) =>
  z
    .string()
    .trim()
    .max(TABLE_TEXT_MAX, { error: `Use at most ${TABLE_TEXT_MAX} characters for the ${label}` })
    .default('');

const saveSchema = z.object({
  id: idField('Choose a table').nullish(),
  venue_id: idField('Choose a venue'),
  label: z
    .string({ error: 'Name the table' })
    .trim()
    .min(1, { error: 'Name the table' })
    .max(TABLE_LABEL_MAX, { error: `Use at most ${TABLE_LABEL_MAX} characters for the table name` })
    .regex(TABLE_LABEL_PATTERN, { error: 'Use letters, numbers, spaces, - or _ for the table name' }),
  area: text('area'),
  floor: text('floor'),
  seats: z
    .number({ error: 'Enter the number of seats' })
    .int({ error: 'Enter a whole number of seats' })
    .min(TABLE_SEATS_MIN, { error: `A table has at least ${TABLE_SEATS_MIN} seat` })
    .max(TABLE_SEATS_MAX, { error: `A table has at most ${TABLE_SEATS_MAX} seats` }),
  sort: z.number().int({ error: 'Enter a whole number for the order' }).min(0).max(TABLE_SORT_MAX).nullish(),
  automations: z
    .object({
      send_paid_to_kitchen: z.boolean().nullish(),
      notify_staff: z.boolean().nullish(),
      request_cleaning: z.boolean().nullish(),
    })
    .nullish(),
});

export type SaveTableInput = z.input<typeof saveSchema>;

const tableIdSchema = idField('Choose a table');
const statusSchema = z.enum(TABLE_STATUSES, { error: 'Choose a table status' });
const floorFilter = z.string().trim().max(TABLE_TEXT_MAX).nullish();

/** A live table and the actor allowed `power` on its venue. */
async function tableFor(ctx: GraphQLContext, idRaw: unknown, session: Session, power: Parameters<typeof requireVenueActor>[3]) {
  const id = parseInput(tableIdSchema, idRaw);
  const table = await VenueTableModel.findOne({ _id: new Types.ObjectId(id), active: true });
  if (!table) return fail('NOT_FOUND', 'Table not found');
  const actor = await requireVenueActor(ctx, table.venue_id, session, power);
  return { table, actor };
}

/** Each table's open task kinds, for its badge on the floor plan. */
async function openTaskKinds(venueId: Types.ObjectId): Promise<Map<string, StaffTaskKind[]>> {
  const tasks = await VenueStaffTaskModel.find({ venue_id: venueId, status: { $in: ['OPEN', 'ACCEPTED'] } }).select('table_id kind').lean();
  const byTable = new Map<string, StaffTaskKind[]>();
  for (const task of tasks) {
    const key = task.table_id.toHexString();
    byTable.set(key, [...(byTable.get(key) ?? []), task.kind]);
  }
  return byTable;
}

const labelTaken = (label: string): never => fail('BAD_USER_INPUT', `There is already a table called ${label}`);

export const venueTableService = {
  /** The floor plan: live tables (one floor, or all), with a count per status and every floor's name for the tabs. */
  async list(ctx: GraphQLContext, venueIdRaw: unknown, floorRaw: unknown, session: Session) {
    const venueId = parseInput(idField('Choose a venue'), venueIdRaw);
    const floor = parseInput(floorFilter, floorRaw);
    const actor = await requireVenueActor(ctx, venueId, session, 'VIEW_TABLES');
    const venue = new Types.ObjectId(actor.venueId);
    const filter = floor ? { venue_id: venue, active: true, floor } : { venue_id: venue, active: true };
    const [rows, floors, tasks] = await Promise.all([
      VenueTableModel.find(filter).sort({ floor: 1, sort: 1, label_key: 1 }).limit(TABLE_LIST_LIMIT).lean(),
      VenueTableModel.distinct('floor', { venue_id: venue, active: true }),
      openTaskKinds(venue),
    ]);
    const counts = { total: rows.length, AVAILABLE: 0, IN_USE: 0, CLEANING: 0, RESERVED: 0 };
    for (const row of rows) counts[row.status] += 1;
    return {
      tables: rows.map((row) => toTablePub(row, tasks.get(row._id.toHexString()))),
      counts: { total: counts.total, available: counts.AVAILABLE, in_use: counts.IN_USE, cleaning: counts.CLEANING, reserved: counts.RESERVED },
      floors: floors
        .map(String)
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b)),
    };
  },

  /** One table with its recent history: seats filled and emptied, status changes, QR opened, orders placed and paid. */
  async get(ctx: GraphQLContext, idRaw: unknown, session: Session) {
    const { table, actor } = await tableFor(ctx, idRaw, session, 'VIEW_TABLES');
    const [tasks, openOrder, history] = await Promise.all([openTaskKinds(table.venue_id), openTableOrder(table, actor), tableHistory(table)]);
    return { ...toTablePub(table, tasks.get(table._id.toHexString())), open_order: openOrder, history };
  },

  /** Add a table (no id) or change one. Its status, QR and history are never touched by a save. */
  async save(ctx: GraphQLContext, input: SaveTableInput, session: Session) {
    const parsed = parseInput(saveSchema, input);
    const actor = await requireVenueActor(ctx, parsed.venue_id, session, 'MANAGE_TABLES');
    const fields = {
      label: parsed.label,
      label_key: parsed.label.toLowerCase(),
      area: parsed.area,
      floor: parsed.floor,
      seats: parsed.seats,
      // Left out, a table keeps its place in the order (a new one starts at 0).
      ...(typeof parsed.sort === 'number' ? { sort: parsed.sort } : {}),
    };
    const automations = Object.fromEntries(
      Object.entries(parsed.automations ?? {})
        .filter(([, value]) => typeof value === 'boolean')
        .map(([key, value]) => [`automations.${key}`, value])
    );
    try {
      const saved = parsed.id
        ? await VenueTableModel.findOneAndUpdate(
            { _id: new Types.ObjectId(parsed.id), venue_id: new Types.ObjectId(actor.venueId), active: true },
            { $set: { ...fields, ...automations } },
            { new: true }
          )
        : await VenueTableModel.create({ ...fields, ...automations, venue_id: new Types.ObjectId(actor.venueId), qr_token: newQrToken() });
      if (!saved) return fail('NOT_FOUND', 'Table not found');
      if (parsed.id) await syncSpaceFromTable(saved);
      logs.server.info(TABLE_LOG, parsed.id ? 'table-updated' : 'table-added', { venueId: actor.venueId, tableId: saved._id.toHexString(), by: actor.kind });
      return toTablePub(saved);
    } catch (error) {
      if (isDuplicateKey(error)) return labelTaken(parsed.label);
      throw error;
    }
  },

  /** Take a table off the floor plan. Its history stays; its open tasks are closed. Orders are untouched. */
  async remove(ctx: GraphQLContext, idRaw: unknown, session: Session) {
    const { table, actor } = await tableFor(ctx, idRaw, session, 'MANAGE_TABLES');
    await VenueTableModel.updateOne({ _id: table._id }, { $set: { active: false } });
    await VenueStaffTaskModel.updateMany(
      { table_id: table._id, open: true },
      { $set: { status: 'DONE', open: false, done_at: new Date(), done_by: actor.label } }
    );
    logs.server.info(TABLE_LOG, 'table-deleted', { venueId: actor.venueId, tableId: table._id.toHexString(), by: actor.kind });
    return true;
  },

  /**
   * Staff set a table's seating status. Never closes or changes an order or a
   * payment. Written to the venue's change log; clearing a table that was being
   * cleaned closes its cleaning task.
   */
  async setStatus(ctx: GraphQLContext, idRaw: unknown, statusRaw: unknown, session: Session) {
    const to = parseInput(statusSchema, statusRaw);
    const { table, actor } = await tableFor(ctx, idRaw, session, 'SET_TABLE_STATUS');
    if (table.status === to) return toTablePub(table);
    const updated = await applyTableStatus(table, { to, source: 'STAFF', actorLabel: actor.label, at: new Date(), kind: 'STATUS_CHANGED' });
    if (!updated) return fail('CONFLICT', 'This table just changed — refresh and try again');
    if (to === 'AVAILABLE') {
      await VenueStaffTaskModel.updateMany(
        { table_id: table._id, kind: 'CLEAN_TABLE', open: true },
        { $set: { status: 'DONE', open: false, done_at: new Date(), done_by: actor.label } }
      );
    }
    logs.server.info(TABLE_LOG, 'status', { venueId: actor.venueId, tableId: table._id.toHexString(), to, by: actor.kind });
    await recordSmartAudit(table.venue_id, 'table_status', `${table.label}: ${table.status}`, `${table.label}: ${to} (by ${actor.label})`);
    return toTablePub(updated);
  },

  /**
   * The table's QR picture and the address it opens: the venue's menu with this
   * table filled in. Only a venue that serves food has a menu to open.
   */
  async qrCode(ctx: GraphQLContext, idRaw: unknown, session: Session) {
    const { table } = await tableFor(ctx, idRaw, session, 'MANAGE_TABLES');
    const venue = await VenueModel.findById(table.venue_id).select('owner_user_id offers_food').lean<{ owner_user_id: Types.ObjectId; offers_food?: boolean }>();
    if (!venue?.offers_food) return fail('FAILED_PRECONDITION', 'Turn on food at this venue first');
    return publicPageService.tableQrCode(table.venue_id.toHexString(), String(venue.owner_user_id), table);
  },

  /** A new QR for the table. Stickers printed with the old one stop working. */
  async rotateQr(ctx: GraphQLContext, idRaw: unknown, session: Session) {
    const { table, actor } = await tableFor(ctx, idRaw, session, 'MANAGE_TABLES');
    table.qr_token = newQrToken();
    await table.save();
    logs.server.info(TABLE_LOG, 'qr-rotated', { venueId: actor.venueId, tableId: table._id.toHexString(), by: actor.kind });
    return toTablePub(table);
  },
};
