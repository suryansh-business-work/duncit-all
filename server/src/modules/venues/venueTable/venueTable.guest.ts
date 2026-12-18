import { z } from 'zod';
import { VENUE_SMART_FLAG } from '@modules/platform/settings/featureFlagKeys';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { parseInput } from '@modules/venues/venueDevice/venueSmart.shared';
import { fail } from '@modules/venues/venueFood/venueFoodOrder.shared';
import { venuePlanIncludes } from '@modules/venues/venuePlan/venuePlan.gate';
import { QR_OPEN_BUCKET_SECONDS, QR_TOKEN_PATTERN, VENUE_STAFF_CALL_OFF } from './venueTable.constants';
import { VenueTableModel, type IVenueTable } from './venueTable.model';
import { raiseStaffTask, recordTableEventOnce } from './venueTable.status';

/**
 * What a guest's phone does from a table's QR sticker: learn which venue and
 * table it is (so the menu page fills the table in), and call a staff member.
 * Both are public and rate-limited; the token is the only proof, and the
 * answer carries nothing beyond what the menu page needs.
 */

const tokenSchema = z.string({ error: 'This table code is not valid' }).trim().regex(QR_TOKEN_PATTERN, { error: 'This table code is not valid' });

const tableByToken = (token: string) =>
  VenueTableModel.findOne({ qr_token: token, active: true }).select('venue_id label area automations');

/** Whether a guest may call staff: the table takes calls and the venue's plan has them. The guest is never told about plans; the menu opens either way. */
const takesCalls = async (table: Pick<IVenueTable, 'venue_id' | 'automations'>) =>
  table.automations.notify_staff && (await venuePlanIncludes(table.venue_id.toHexString(), VENUE_SMART_FLAG.TABLE_QR));

export const venueTableGuestService = {
  /** The venue and table a QR names, or null for a sticker that no longer works. Counts one "QR menu opened" per table per two minutes. */
  async byQr(tokenRaw: unknown) {
    const token = parseInput(tokenSchema, tokenRaw);
    const table = await tableByToken(token);
    if (!table) return null;
    const venue = await VenueModel.findById(table.venue_id).select('venue_name').lean();
    if (!venue) return null;
    const now = new Date();
    const bucket = Math.floor(now.getTime() / (QR_OPEN_BUCKET_SECONDS * 1000));
    await recordTableEventOnce({
      venue_id: table.venue_id,
      table_id: table._id,
      kind: 'QR_OPENED',
      source: 'GUEST',
      actor_label: 'Guest',
      dedupe_key: `qr:${table._id.toHexString()}:${bucket}`,
      at: now,
    });
    return {
      venue_id: table.venue_id.toHexString(),
      venue_name: venue.venue_name,
      table_label: table.label,
      table_area: table.area,
      can_call_staff: await takesCalls(table),
    };
  },

  /** "Call a staff member": raises one service call for the table, however often it is pressed until staff take it. */
  async callStaff(tokenRaw: unknown) {
    const token = parseInput(tokenSchema, tokenRaw);
    const table = await tableByToken(token);
    if (!table) return fail('NOT_FOUND', 'This table code is not valid');
    if (!(await takesCalls(table))) return fail(VENUE_STAFF_CALL_OFF, 'This venue does not take staff calls from the table');
    const { task, created } = await raiseStaffTask(table, 'SERVICE_CALL', 'GUEST_QR');
    if (created) {
      await recordTableEventOnce({
        venue_id: table.venue_id,
        table_id: table._id,
        kind: 'SERVICE_CALLED',
        source: 'GUEST',
        actor_label: 'Guest',
        dedupe_key: `call:${task._id.toHexString()}`,
        at: task.created_at,
      });
    }
    return { called: true, already_called: !created, called_at: task.created_at.toISOString() };
  },
};
