import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { logs } from '@observability/log';
import { VideoDeviceModel, type IVideoDevice } from './device.model';
import { VideoJobModel } from './job.model';
import { badInput, bounded, isId, iso, line, notFound, record, tierOf, versionAtLeast, type VideoActor } from './videoGen.shared';
import {
  DEVICE_ONLINE_MS,
  EMPTY_COMFY,
  EMPTY_HARDWARE,
  MIN_BRIDGE_VERSION,
  MIN_VRAM_MB,
  OPEN_JOB_STATUSES,
  type DeviceComfy,
  type DeviceHardware,
  type GateReason,
} from './videoGen.types';

/**
 * Pairing a computer, hearing from it, and deciding whether it may render.
 *
 * The bridge only ever calls out to this server, so nothing on the marketer's
 * computer listens for a connection and no browser talks to localhost.
 */

const PAIRING_TTL_MS = 10 * 60_000;
const MAX_DEVICES = 10;
/** No 0/O, 1/I/L: the code is read off one screen and typed into another. */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 10;
const MAX_LISTED = 2000;
const MAX_MB = 4_000_000;

const sha256 = (value: string): string => createHash('sha256').update(value).digest('hex');
const newCode = (): string => Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
/** A code as it was typed: case, spaces and dashes do not matter. */
const cleanCode = (value: unknown): string => line(value, 40).toUpperCase().replaceAll(/[^A-Z\d]/g, '');

/* ------------------------------- what a bridge reports ------------------------------- */

const mb = (value: unknown): number => Math.round(bounded(value, 0, MAX_MB, 0));
const names = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string').map((item) => item.slice(0, 200)).slice(0, MAX_LISTED) : [];

export function readHardware(raw: unknown): DeviceHardware {
  const item = record(raw);
  return {
    gpu_name: line(item.gpu_name, 120),
    gpu_kind: line(item.gpu_kind, 20).toLowerCase(),
    vram_total_mb: mb(item.vram_total_mb),
    vram_free_mb: mb(item.vram_free_mb),
    driver: line(item.driver, 60),
    cpu_name: line(item.cpu_name, 120),
    cpu_cores: Math.round(bounded(item.cpu_cores, 0, 1024, 0)),
    ram_total_mb: mb(item.ram_total_mb),
    ram_free_mb: mb(item.ram_free_mb),
    os: line(item.os, 80),
  };
}

export function readComfy(raw: unknown): DeviceComfy {
  const item = record(raw);
  if (item.state !== 'CONNECTED') return { ...EMPTY_COMFY, url: line(item.url, 120) };
  return {
    state: 'CONNECTED',
    url: line(item.url, 120),
    version: line(item.version, 40),
    queue_running: Math.round(bounded(item.queue_running, 0, 10_000, 0)),
    queue_pending: Math.round(bounded(item.queue_pending, 0, 10_000, 0)),
    models: names(item.models),
    nodes: names(item.nodes),
  };
}

/* --------------------------------------- the gate ------------------------------------- */

/** The kinds of device ComfyUI can render video on here. */
const COMPATIBLE_KINDS = new Set(['cuda', 'xpu']);

export const isOnline = (device: Pick<IVideoDevice, 'last_seen_at'>, now = Date.now()): boolean =>
  device.last_seen_at !== null && now - device.last_seen_at.getTime() <= DEVICE_ONLINE_MS;

/** Why this computer cannot render, in the order a person would fix it; empty when it can. */
export function gateReasons(device: IVideoDevice | null, now = Date.now()): GateReason[] {
  if (!device) return ['NO_DEVICE'];
  if (!isOnline(device, now)) return ['BRIDGE_OFFLINE'];
  if (!versionAtLeast(device.bridge_version, MIN_BRIDGE_VERSION)) return ['BRIDGE_OUTDATED'];
  if (device.comfy.state !== 'CONNECTED') return ['COMFY_NOT_DETECTED'];
  if (!COMPATIBLE_KINDS.has(device.hardware.gpu_kind)) return ['NO_COMPATIBLE_GPU'];
  return device.hardware.vram_total_mb < MIN_VRAM_MB ? ['LOW_VRAM'] : [];
}

/** The person's computer heard from last; null when they have paired none. */
export function activeDevice(userId: string): Promise<IVideoDevice | null> {
  return VideoDeviceModel.findOne({ user_id: userId, revoked_at: null, paired_at: { $ne: null } })
    .sort({ last_seen_at: -1 })
    .exec();
}

export function toPubDevice(device: IVideoDevice) {
  const reasons = gateReasons(device);
  return {
    id: String(device._id),
    name: device.name,
    online: isOnline(device),
    ready: reasons.length === 0,
    reasons,
    tier: tierOf(device.hardware.vram_total_mb),
    bridge_version: device.bridge_version,
    hardware: { ...EMPTY_HARDWARE, ...plain(device.hardware) },
    comfy: { ...EMPTY_COMFY, ...plain(device.comfy) },
    paired_at: iso(device.paired_at),
    last_seen_at: iso(device.last_seen_at),
  };
}

/** A mongoose subdocument as plain data; spreading one directly loses its fields. */
function plain<T extends object>(value: T): T {
  const doc = value as T & { toObject?: () => T };
  return typeof doc.toObject === 'function' ? doc.toObject() : value;
}

/* --------------------------------------- pairing -------------------------------------- */

export const deviceService = {
  async list(actor: VideoActor) {
    const docs = await VideoDeviceModel.find({ user_id: actor.id, revoked_at: null, paired_at: { $ne: null } })
      .sort({ last_seen_at: -1 })
      .limit(MAX_DEVICES);
    return docs.map(toPubDevice);
  },

  /** A code to type into the bridge. Asking again replaces a code that was not used. */
  async startPairing(actor: VideoActor) {
    const paired = await VideoDeviceModel.countDocuments({ user_id: actor.id, revoked_at: null, paired_at: { $ne: null } });
    if (paired >= MAX_DEVICES) throw badInput(`You have paired ${MAX_DEVICES} computers. Remove one before adding another.`);
    await VideoDeviceModel.deleteMany({ user_id: actor.id, paired_at: null });
    const code = newCode();
    const expires = new Date(Date.now() + PAIRING_TTL_MS);
    await VideoDeviceModel.create({ user_id: actor.id, pairing_hash: sha256(code), pairing_expires_at: expires });
    return { code, expires_at: expires.toISOString() };
  },

  /** The bridge spends a code once and is told its secret once; null for a code that is wrong, used or late. */
  async pair(input: unknown): Promise<{ device_id: string; secret: string } | null> {
    const item = record(input);
    const code = cleanCode(item.code);
    if (code.length !== CODE_LENGTH) return null;
    const secret = randomBytes(32).toString('hex');
    const now = new Date();
    const device = await VideoDeviceModel.findOneAndUpdate(
      { pairing_hash: sha256(code), paired_at: null, pairing_expires_at: { $gt: now } },
      {
        $set: {
          name: line(item.name, 80) || 'My computer',
          bridge_version: line(item.version, 20),
          secret_hash: sha256(secret),
          pairing_hash: '',
          pairing_expires_at: null,
          paired_at: now,
          last_seen_at: now,
        },
      },
      { new: true }
    );
    if (!device) return null;
    logs.server.info('video-gen', 'paired', { device_id: String(device._id), user_id: device.user_id });
    return { device_id: String(device._id), secret };
  },

  /** The computer a secret belongs to, or null: wrong, or removed. */
  async authenticate(deviceId: string, secret: string): Promise<IVideoDevice | null> {
    if (!isId(deviceId) || !/^[\da-f]{64}$/.test(secret)) return null;
    const device = await VideoDeviceModel.findOne({ _id: deviceId, revoked_at: null }).select('+secret_hash');
    if (!device?.secret_hash) return null;
    const expected = Buffer.from(device.secret_hash, 'hex');
    const given = Buffer.from(sha256(secret), 'hex');
    return expected.length === given.length && timingSafeEqual(expected, given) ? device : null;
  },

  /** What the bridge measured, kept as its last word; also its heartbeat. */
  async heard(device: IVideoDevice, report: unknown): Promise<IVideoDevice> {
    const item = record(report);
    const updated = await VideoDeviceModel.findOneAndUpdate(
      { _id: device._id, revoked_at: null },
      {
        $set: {
          last_seen_at: new Date(),
          bridge_version: line(item.version, 20) || device.bridge_version,
          ...(item.hardware ? { hardware: readHardware(item.hardware) } : {}),
          ...(item.comfy ? { comfy: readComfy(item.comfy) } : {}),
        },
      },
      { new: true }
    );
    return updated ?? device;
  },

  /** A computer that removed itself. */
  async forget(device: IVideoDevice): Promise<{ ok: true }> {
    await deviceService.revoke(String(device._id), { id: device.user_id });
    return { ok: true };
  },

  /** Remove a computer: its secret stops working at once and its waiting jobs are cancelled. */
  async revoke(id: string, actor: Pick<VideoActor, 'id'>): Promise<boolean> {
    const device = isId(id)
      ? await VideoDeviceModel.findOneAndUpdate(
          { _id: id, user_id: actor.id, revoked_at: null },
          { $set: { revoked_at: new Date(), secret_hash: '', pairing_hash: '' } }
        )
      : null;
    if (!device) throw notFound('That computer is no longer paired.');
    await VideoJobModel.updateMany(
      { device_id: id, status: { $in: OPEN_JOB_STATUSES } },
      { $set: { status: 'CANCELLED', error_code: 'DEVICE_REMOVED', error: 'The computer was removed.', finished_at: new Date(), lease_until: null, preview: null } }
    );
    logs.server.info('video-gen', 'revoked', { device_id: id, user_id: actor.id });
    return true;
  },
};
