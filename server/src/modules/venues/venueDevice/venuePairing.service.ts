import crypto from 'node:crypto';
import { Types } from 'mongoose';
import QRCode from 'qrcode';
import { z } from 'zod';
import type { GraphQLContext } from '@context';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { addPairedCamera, assertPairedCameraAllowed } from '@modules/venues/venueCamera/venueCamera.paired';
import { pairedCameraSchema } from '@modules/venues/venueCamera/venueCamera.validate';
import { fail } from '@modules/venues/venueFood/venueFoodOrder.shared';
import { logs } from '@observability/log';
import { requireVenueActor } from './venueDevice.actor';
import {
  DEVICE_LOG,
  DEVICE_MODEL_MAX,
  DEVICE_NAME_MAX,
  PAIRING_CODE_MAX_ATTEMPTS,
  PAIRING_CODE_PATTERN,
  PAIRING_CODE_TTL_SECONDS,
  PAIRING_QR_PREFIX,
  VENUE_DEVICE_PLATFORMS,
  VENUE_DEVICE_POWERS,
  VENUE_DEVICE_ROLES,
  VENUE_PAIRING_CODE_INVALID,
} from './venueDevice.constants';
import { VenueDeviceModel } from './venueDevice.model';
import { toDevicePub } from './venueDevice.pub';
import { signDeviceSession } from './venueDevice.session';
import { VenuePairingCodeModel, type IVenuePairingCode } from './venuePairing.model';
import { assertCallerAllowed, callerKeys, recordCallerFailure } from './venuePairing.throttle';
import { derivedKey, idField, isDuplicateKey, parseInput, recordSmartAudit } from './venueSmart.shared';

/**
 * Pairing a second phone: the owner (or a manager device) makes a six-digit
 * code for one role and one device name; the new phone types or scans it,
 * reviews what it is joining, and accepts (or declines). Accepting is single
 * use — the code is spent in the same atomic write that checks it.
 */

const NEW_CODE_TRIES = 5;

const createSchema = z
  .object({
    venue_id: idField('Choose a venue'),
    role: z.enum(VENUE_DEVICE_ROLES, { error: 'Choose what this device will do' }),
    device_name: z
      .string({ error: 'Name the device' })
      .trim()
      .min(1, { error: 'Name the device' })
      .max(DEVICE_NAME_MAX, { error: `Use at most ${DEVICE_NAME_MAX} characters for the device name` }),
    camera: pairedCameraSchema.nullish(),
  })
  .refine((input) => !input.camera || input.role === 'CAMERA', { error: 'Only a camera phone comes with a camera', path: ['camera'] });

const codeSchema = z.string({ error: 'Enter the 6-digit code' }).trim().regex(PAIRING_CODE_PATTERN, { error: 'Enter the 6-digit code' });

const deviceInfoSchema = z.object({
  platform: z.enum(VENUE_DEVICE_PLATFORMS, { error: 'Unknown platform' }),
  model: z.string().trim().max(DEVICE_MODEL_MAX, { error: `Use at most ${DEVICE_MODEL_MAX} characters for the model` }).default(''),
});

export interface CreatePairingInput {
  venue_id: string;
  role: string;
  device_name: string;
  camera?: { name: string; area?: string | null; purpose: string } | null;
}

export interface DeviceInfoInput {
  platform: string;
  model?: string | null;
}

const codeHash = (code: string) =>
  crypto.createHmac('sha256', derivedKey('venue_device_pairing')).update(code).digest('hex');

/**
 * The code as a picture. One PNG row filter (2, "Up") in place of trying all
 * five on every row: a QR's rows mostly repeat the row above, so it is less
 * work on every pairing and a smaller picture, with the same pixels.
 */
const qrPicture = async (payload: string) => {
  const rendererOpts = { deflateStrategy: 0, filterType: 2 };
  const png = await QRCode.toBuffer(payload, { width: 512, margin: 1, rendererOpts });
  return `data:image/png;base64,${png.toString('base64')}`;
};

const newCode = () => String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');

const invalidCode = (): never => fail(VENUE_PAIRING_CODE_INVALID, 'This code is not valid or has expired. Ask for a new one.');

/** The live code behind what a caller typed, spending one look — or a counted failure and the one refusal. */
async function liveCode(ctx: GraphQLContext, raw: unknown, update: Record<string, unknown>): Promise<IVenuePairingCode> {
  const code = parseInput(codeSchema, raw);
  const keys = callerKeys(ctx);
  await assertCallerAllowed(keys);
  const found = await VenuePairingCodeModel.findOneAndUpdate(
    { code_hash: codeHash(code), status: 'ACTIVE', expires_at: { $gt: new Date() }, attempts: { $lt: PAIRING_CODE_MAX_ATTEMPTS } },
    { ...update, $inc: { attempts: 1 } },
    { new: true }
  );
  if (found) return found;
  await recordCallerFailure(keys);
  logs.server.info(DEVICE_LOG, 'pairing-miss', {});
  return invalidCode();
}

async function insertCode(base: Record<string, unknown>) {
  for (let attempt = 0; attempt < NEW_CODE_TRIES; attempt += 1) {
    const code = newCode();
    try {
      const saved = await VenuePairingCodeModel.create({ ...base, code_hash: codeHash(code) });
      return { code, saved };
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;
    }
  }
  return fail('CONFLICT', 'A code could not be made right now — try again');
}

/** The camera that comes with the phone. The phone has joined either way: a camera that could not be saved is added by hand. */
async function addCameraOf(spent: IVenuePairingCode, deviceId: Types.ObjectId) {
  if (!spent.camera) return;
  try {
    await addPairedCamera(spent.venue_id, deviceId, spent.camera);
  } catch (error) {
    logs.server.error(DEVICE_LOG, 'pairing-camera', { venueId: spent.venue_id.toHexString(), deviceId: deviceId.toHexString(), error });
  }
}

export const venuePairingService = {
  /** Owner or manager device: a fresh code for one role and device name. Any earlier unused code of the same maker stops working. */
  async create(ctx: GraphQLContext, input: CreatePairingInput, deviceSession?: string | null) {
    const parsed = parseInput(createSchema, input);
    const actor = await requireVenueActor(ctx, parsed.venue_id, deviceSession, 'MANAGE_DEVICES');
    if (parsed.camera) await assertPairedCameraAllowed(actor.venueId, parsed.camera);
    const venueId = new Types.ObjectId(actor.venueId);
    const makerId = actor.kind === 'DEVICE' ? String(actor.deviceId) : String(actor.userId);
    const now = new Date();
    await VenuePairingCodeModel.updateMany({ venue_id: venueId, created_by_id: makerId, status: 'ACTIVE' }, { $set: { status: 'REPLACED' } });
    await VenuePairingCodeModel.updateMany({ status: 'ACTIVE', expires_at: { $lte: now } }, { $set: { status: 'EXPIRED' } });
    const { code, saved } = await insertCode({
      venue_id: venueId,
      role: parsed.role,
      device_name: parsed.device_name,
      camera: parsed.camera ?? null,
      expires_at: new Date(now.getTime() + PAIRING_CODE_TTL_SECONDS * 1000),
      created_by_kind: actor.kind,
      created_by_id: makerId,
      created_by_label: actor.label,
      created_by_user_id: actor.userId ? new Types.ObjectId(actor.userId) : null,
    });
    logs.server.info(DEVICE_LOG, 'pairing-code', { venueId: actor.venueId, role: parsed.role, by: actor.kind });
    const qrPayload = `${PAIRING_QR_PREFIX}${code}`;
    return {
      code,
      qr_payload: qrPayload,
      qr_data_url: await qrPicture(qrPayload),
      expires_at: saved.expires_at.toISOString(),
      role: saved.role,
      device_name: saved.device_name,
    };
  },

  /** Public: what a code would join, so the new phone can review it before accepting. */
  async preview(ctx: GraphQLContext, code: unknown) {
    const found = await liveCode(ctx, code, {});
    const venue = await VenueModel.findById(found.venue_id).select('venue_name locality city address_line1').lean();
    const location = [venue?.address_line1, venue?.locality, venue?.city].filter(Boolean).join(', ');
    return {
      venue_id: found.venue_id.toHexString(),
      venue_name: venue?.venue_name ?? '',
      area: venue?.locality ?? '',
      location,
      role: found.role,
      device_name: found.device_name,
      paired_by: found.created_by_label,
      permissions: VENUE_DEVICE_POWERS[found.role],
      expires_at: found.expires_at.toISOString(),
    };
  },

  /** Public: join the venue. Spends the code; answers the device and its session — once. */
  async accept(ctx: GraphQLContext, code: unknown, deviceInfo: DeviceInfoInput) {
    const info = parseInput(deviceInfoSchema, deviceInfo);
    const now = new Date();
    const spent = await liveCode(ctx, code, { $set: { status: 'USED', used_at: now } });
    let device;
    try {
      device = await VenueDeviceModel.create({
        venue_id: spent.venue_id,
        name: spent.device_name,
        role: spent.role,
        platform: info.platform,
        device_model: info.model,
        last_seen_at: now,
        paired_by: spent.created_by_label,
        paired_by_user_id: spent.created_by_user_id,
      });
    } catch (error) {
      // The device could not be saved: give the code back so the phone can try again.
      await VenuePairingCodeModel.updateOne({ _id: spent._id }, { $set: { status: 'ACTIVE', used_at: null } });
      logs.server.error(DEVICE_LOG, 'pairing-accept', { venueId: spent.venue_id.toHexString(), error });
      throw error;
    }
    await addCameraOf(spent, device._id);
    const { session, expires_at } = signDeviceSession(device);
    logs.server.info(DEVICE_LOG, 'paired', { venueId: spent.venue_id.toHexString(), deviceId: device._id.toHexString(), role: device.role });
    await recordSmartAudit(spent.venue_id, 'device', '', `${device.name} · ${device.role} (paired by ${spent.created_by_label})`);
    return { device_session: session, expires_at: expires_at.toISOString(), device: toDevicePub(device, now) };
  },

  /** Public: the new phone says no. The code stops working. */
  async decline(ctx: GraphQLContext, code: unknown) {
    const declined = await liveCode(ctx, code, { $set: { status: 'DECLINED' } });
    logs.server.info(DEVICE_LOG, 'pairing-declined', { venueId: declined.venue_id.toHexString() });
    return true;
  },
};
