import { Types } from 'mongoose';
import { z } from 'zod';
import type { GraphQLContext } from '@context';
import { assertFeatureEnabled } from '@modules/platform/settings/featureFlag.gate';
import { VENUE_SMART_FLAG } from '@modules/platform/settings/featureFlagKeys';
import { badInputField, parseInput } from '@modules/venues/venueDevice/venueSmart.shared';
import { fail } from '@modules/venues/venueFood/venueFoodOrder.shared';
import { VenueTableModel } from '@modules/venues/venueTable/venueTable.model';
import { logs } from '@observability/log';
import { CAMERA_LOG, CAMERA_STATUSES, COUNTER_LEASE_SECONDS, VENUE_CAMERA_LEASE_HELD } from './venueCamera.constants';
import { pubOf, sourceFor } from './venueCamera.service';
import { lineSchema, settingsSchema, zonesSchema } from './venueCamera.validate';
import { VenueCameraSourceModel } from './venueCameraSource.model';

/**
 * What a camera watches (its counting line or its table zones), how it runs,
 * whether it is paused, and which one device counts it right now.
 */

type Session = string | null | undefined;

const statusSchema = z.enum(CAMERA_STATUSES, { error: 'Choose a camera status' });

/** One device counts a doorway at a time. The lease is taken, renewed and handed over in single guarded writes. */
const leaseFlag = (purpose: string) => (purpose === 'ENTRY' ? VENUE_SMART_FLAG.FOOTFALL : VENUE_SMART_FLAG.TABLE_MONITORING);

const LEASE_FREE = (deviceId: Types.ObjectId, now: Date) => ({
  $or: [{ counter_lease: null }, { 'counter_lease.until': { $lte: now } }, { 'counter_lease.device_id': deviceId }],
});

export const venueCameraConfigService = {
  /** The doorway's counting line, or null to remove it. Entry cameras only. */
  async setLine(ctx: GraphQLContext, idRaw: unknown, lineRaw: unknown, session: Session) {
    const { source } = await sourceFor(ctx, idRaw, session, 'MANAGE_CAMERAS');
    const line = lineRaw === null || lineRaw === undefined ? null : parseInput(lineSchema, lineRaw);
    if (line && source.purpose !== 'ENTRY') return badInputField('counting_line', 'Only an entry camera counts people at a line');
    source.counting_line = line;
    await source.save();
    return pubOf(source);
  },

  /** The tables a camera watches, each as a polygon on its picture. Table cameras only. */
  async setZones(ctx: GraphQLContext, idRaw: unknown, zonesRaw: unknown, session: Session) {
    await assertFeatureEnabled(VENUE_SMART_FLAG.TABLE_MONITORING);
    const zones = parseInput(zonesSchema, zonesRaw);
    const { source } = await sourceFor(ctx, idRaw, session, 'MANAGE_CAMERAS');
    if (zones.length > 0 && source.purpose !== 'TABLES') return badInputField('table_zones', 'Only a table camera watches tables');
    const ids = zones.map((zone) => new Types.ObjectId(zone.table_id));
    const found = await VenueTableModel.countDocuments({ _id: { $in: ids }, venue_id: source.venue_id, active: true });
    if (found !== ids.length) return badInputField('table_zones', 'Choose tables of this venue');
    source.set(
      'table_zones',
      zones.map((zone, index) => ({ ...zone, table_id: ids[index] }))
    );
    await source.save();
    return pubOf(source);
  },

  async setSettings(ctx: GraphQLContext, idRaw: unknown, settingsRaw: unknown, session: Session) {
    const settings = parseInput(settingsSchema, settingsRaw);
    const { source } = await sourceFor(ctx, idRaw, session, 'MANAGE_CAMERAS');
    source.set('settings', settings);
    await source.save();
    return pubOf(source);
  },

  /**
   * Pause or resume (MANAGE_CAMERAS), or a camera device reporting its stream
   * ONLINE, OFFLINE or LOST. A device never un-pauses a camera the venue paused.
   */
  async setStatus(ctx: GraphQLContext, idRaw: unknown, statusRaw: unknown, session: Session) {
    const status = parseInput(statusSchema, statusRaw);
    const power = status === 'PAUSED' ? 'MANAGE_CAMERAS' : (['MANAGE_CAMERAS', 'CAMERA_REPORT'] as const);
    const { source, actor } = await sourceFor(ctx, idRaw, session, power);
    const reporting = actor.kind === 'DEVICE' && actor.role !== 'MANAGER';
    if (reporting && source.status === 'PAUSED') return pubOf(source);
    source.status = status;
    if (reporting) source.last_heartbeat_at = new Date();
    await source.save();
    logs.server.info(CAMERA_LOG, 'status', { venueId: actor.venueId, sourceId: source._id.toHexString(), status, by: actor.kind });
    return pubOf(source);
  },

  /** A camera device takes (or renews) the counter of a source. Refused while another device's lease runs. */
  async claimCounter(ctx: GraphQLContext, idRaw: unknown, session: Session) {
    const { source, actor } = await sourceFor(ctx, idRaw, session, 'CAMERA_REPORT');
    await assertFeatureEnabled(leaseFlag(source.purpose));
    if (actor.kind !== 'DEVICE') return fail('VENUE_DEVICE_FORBIDDEN', 'Only a camera phone or AI processor counts a camera');
    const deviceId = new Types.ObjectId(actor.deviceId);
    const now = new Date();
    const until = new Date(now.getTime() + COUNTER_LEASE_SECONDS * 1000);
    const claimed = await VenueCameraSourceModel.findOneAndUpdate(
      { _id: source._id, active: true, ...LEASE_FREE(deviceId, now) },
      { $set: { counter_lease: { device_id: deviceId, until } } },
      { new: true }
    );
    if (!claimed) return fail(VENUE_CAMERA_LEASE_HELD, 'Another device is counting this camera right now');
    return pubOf(claimed);
  },

  /** Give the counter back (the device's own lease), or — for the owner or a manager — take it from whoever holds it. */
  async releaseCounter(ctx: GraphQLContext, idRaw: unknown, session: Session) {
    const { source, actor } = await sourceFor(ctx, idRaw, session, ['MANAGE_CAMERAS', 'CAMERA_REPORT']);
    await assertFeatureEnabled(leaseFlag(source.purpose));
    const manages = actor.role === 'OWNER' || actor.role === 'MANAGER';
    // Guard on a lease being there: the write also stamps updated_at, so an unguarded one always reads as a change.
    const filter = manages
      ? { _id: source._id, counter_lease: { $ne: null } }
      : { _id: source._id, 'counter_lease.device_id': new Types.ObjectId(actor.deviceId) };
    const result = await VenueCameraSourceModel.updateOne(filter, { $set: { counter_lease: null } });
    return result.modifiedCount > 0;
  },
};
