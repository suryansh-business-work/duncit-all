import { Types } from 'mongoose';
import { z } from 'zod';
import type { GraphQLContext } from '@context';
import { fail } from '@modules/venues/venueFood/venueFoodOrder.shared';
import { logs } from '@observability/log';
import { requireDeviceActor, requireVenueActor } from './venueDevice.actor';
import {
  DEVICE_LOG,
  DEVICE_NAME_MAX,
  DEVICE_ONLINE_WINDOW_MINUTES,
  DEVICE_SESSION_RENEW_WITHIN_SECONDS,
  VENUE_DEVICE_GROUP,
  VENUE_DEVICE_ROLES,
} from './venueDevice.constants';
import { VenueDeviceModel, type IVenueDevice } from './venueDevice.model';
import { toDevicePub } from './venueDevice.pub';
import { sessionSecondsLeft, signDeviceSession } from './venueDevice.session';
import { idField, parseInput, recordSmartAudit } from './venueSmart.shared';

/**
 * The owner's (or a manager device's) list of paired devices, and what can be
 * changed on one: its name, its role, or its pairing taken away.
 */

const deviceIdSchema = idField('Choose a device');
const nameSchema = z
  .string({ error: 'Name the device' })
  .trim()
  .min(1, { error: 'Name the device' })
  .max(DEVICE_NAME_MAX, { error: `Use at most ${DEVICE_NAME_MAX} characters for the device name` });
const roleSchema = z.enum(VENUE_DEVICE_ROLES, { error: 'Choose what this device will do' });

const describe = (device: Pick<IVenueDevice, 'name' | 'role'>) => `${device.name} · ${device.role}`;

/** A paired (not revoked) device and the actor allowed to change it. */
async function managedDevice(ctx: GraphQLContext, deviceIdRaw: unknown, deviceSession: string | null | undefined) {
  const deviceId = parseInput(deviceIdSchema, deviceIdRaw);
  const device = await VenueDeviceModel.findOne({ _id: new Types.ObjectId(deviceId), revoked_at: null });
  if (!device) return fail('NOT_FOUND', 'Device not found');
  const actor = await requireVenueActor(ctx, device.venue_id, deviceSession, 'MANAGE_DEVICES');
  return { device, actor };
}

export const venueDeviceService = {
  /** The venue's paired devices, split the way the screen shows them. */
  async list(ctx: GraphQLContext, venueId: string, deviceSession?: string | null) {
    const actor = await requireVenueActor(ctx, venueId, deviceSession, 'MANAGE_DEVICES');
    const now = new Date();
    const rows = await VenueDeviceModel.find({ venue_id: new Types.ObjectId(actor.venueId), revoked_at: null }).sort({ created_at: 1, _id: 1 }).lean();
    const devices = rows.map((row) => toDevicePub(row, now));
    return {
      management: devices.filter((device) => VENUE_DEVICE_GROUP[device.role] === 'MANAGEMENT'),
      local_ai: devices.filter((device) => VENUE_DEVICE_GROUP[device.role] === 'LOCAL_AI'),
      online: devices.filter((device) => device.online).length,
      total: devices.length,
      online_window_minutes: DEVICE_ONLINE_WINDOW_MINUTES,
    };
  },

  async rename(ctx: GraphQLContext, deviceIdRaw: unknown, nameRaw: unknown, deviceSession?: string | null) {
    const name = parseInput(nameSchema, nameRaw);
    const { device, actor } = await managedDevice(ctx, deviceIdRaw, deviceSession);
    device.name = name;
    await device.save();
    logs.server.info(DEVICE_LOG, 'renamed', { venueId: actor.venueId, deviceId: device._id.toHexString(), by: actor.kind });
    return toDevicePub(device, new Date());
  },

  /** A new role takes effect on the device's next call: the role is read from the device row every time. */
  async setRole(ctx: GraphQLContext, deviceIdRaw: unknown, roleRaw: unknown, deviceSession?: string | null) {
    const role = parseInput(roleSchema, roleRaw);
    const { device, actor } = await managedDevice(ctx, deviceIdRaw, deviceSession);
    const before = describe(device);
    if (device.role !== role) {
      device.role = role;
      await device.save();
      logs.server.info(DEVICE_LOG, 'role', { venueId: actor.venueId, deviceId: device._id.toHexString(), role, by: actor.kind });
      await recordSmartAudit(device.venue_id, 'device', before, `${describe(device)} (changed by ${actor.label})`);
    }
    return toDevicePub(device, new Date());
  },

  /** Sign the device out for good. It must be paired again with a new code. */
  async revoke(ctx: GraphQLContext, deviceIdRaw: unknown, deviceSession?: string | null) {
    const { device, actor } = await managedDevice(ctx, deviceIdRaw, deviceSession);
    const revoked = await VenueDeviceModel.findOneAndUpdate(
      { _id: device._id, revoked_at: null },
      { $set: { revoked_at: new Date() }, $inc: { session_version: 1 } },
      { new: true }
    );
    if (!revoked) return fail('NOT_FOUND', 'Device not found');
    logs.server.info(DEVICE_LOG, 'revoked', { venueId: actor.venueId, deviceId: device._id.toHexString(), by: actor.kind });
    await recordSmartAudit(device.venue_id, 'device', describe(device), `${describe(device)} (signed out by ${actor.label})`);
    return toDevicePub(revoked, new Date());
  },

  /**
   * A device says it is alive. Answers the server's clock and, in the session's
   * last month, a fresh session the device keeps instead of the old one.
   */
  async heartbeat(deviceSession: string) {
    const actor = await requireDeviceActor(deviceSession, []);
    const now = new Date();
    const device = await VenueDeviceModel.findOneAndUpdate(
      { _id: new Types.ObjectId(actor.deviceId), revoked_at: null },
      { $set: { last_seen_at: now } },
      { new: true }
    );
    if (!device) return fail('NOT_FOUND', 'Device not found');
    const renew = sessionSecondsLeft(deviceSession.trim()) <= DEVICE_SESSION_RENEW_WITHIN_SECONDS;
    const renewed = renew ? signDeviceSession(device) : null;
    return {
      device: toDevicePub(device, now),
      server_time: now.toISOString(),
      device_session: renewed?.session ?? null,
      expires_at: renewed ? renewed.expires_at.toISOString() : null,
    };
  },
};
