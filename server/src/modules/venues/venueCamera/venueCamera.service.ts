import { Types } from 'mongoose';
import { z } from 'zod';
import type { GraphQLContext } from '@context';
import { requireVenueActor, type VenueActor } from '@modules/venues/venueDevice/venueDevice.actor';
import { VenueDeviceModel } from '@modules/venues/venueDevice/venueDevice.model';
import { badInputField, idField, isDuplicateKey, parseInput } from '@modules/venues/venueDevice/venueSmart.shared';
import { fail } from '@modules/venues/venueFood/venueFoodOrder.shared';
import { logs } from '@observability/log';
import { CAMERA_LOG, NETWORK_CAMERA_KINDS } from './venueCamera.constants';
import { assertAnyCameraEnabled, assertCameraKindEnabled } from './venueCamera.flags';
import { tableLabels, toSourcePub } from './venueCamera.pub';
import { sourceSchema, type SourceInput } from './venueCamera.validate';
import { VenueCameraSourceModel, type IVenueCameraSource } from './venueCameraSource.model';

/**
 * Camera sources: what each camera is, which phone films and which runs the
 * AI. Setting them up needs MANAGE_CAMERAS; a camera phone or AI processor
 * (CAMERA_REPORT) reads only the sources it films or processes.
 */

type Session = string | null | undefined;

export const KIND_FILTERS = ['ALL', 'PHONE', 'IP'] as const;
const kindFilter = z.enum(KIND_FILTERS, { error: 'Choose All, Phones or IP' }).nullish();

/** True when the actor may see this source: a manager or owner sees all; a camera device only its own. */
const seesSource = (actor: VenueActor, source: Pick<IVenueCameraSource, 'capture_device_id' | 'processor_device_id'>) =>
  actor.role === 'OWNER' ||
  actor.role === 'MANAGER' ||
  [source.capture_device_id, source.processor_device_id].some((id) => id !== null && id.toHexString() === actor.deviceId);

/** A live source of a venue, with its flag checked and the actor allowed `power`. */
export async function sourceFor(ctx: GraphQLContext, idRaw: unknown, session: Session, power: Parameters<typeof requireVenueActor>[3]) {
  const id = parseInput(idField('Choose a camera'), idRaw);
  const source = await VenueCameraSourceModel.findOne({ _id: new Types.ObjectId(id), active: true });
  if (!source) return fail('NOT_FOUND', 'Camera not found');
  await assertCameraKindEnabled(source.kind);
  const actor = await requireVenueActor(ctx, source.venue_id, session, power);
  if (!seesSource(actor, source)) return fail('VENUE_DEVICE_FORBIDDEN', 'This device does not run this camera');
  return { source, actor };
}

/** A device of the venue, still paired, that runs the AI. */
async function aiDevice(venueId: Types.ObjectId, id: string | null | undefined, field: string): Promise<Types.ObjectId | null> {
  if (!id) return null;
  const device = await VenueDeviceModel.exists({ _id: new Types.ObjectId(id), venue_id: venueId, revoked_at: null, role: { $in: ['CAMERA', 'PROCESSOR'] } });
  return device ? device._id : badInputField(field, 'Choose a camera phone or AI processor paired with this venue');
}

/** The kind-specific rules the schema alone cannot say. */
function checkKind(input: z.output<typeof sourceSchema>) {
  if (input.kind === 'PHONE') {
    if (input.network) badInputField('network', 'A phone camera has no network address');
    if (!input.capture_device_id) badInputField('capture_device_id', 'Choose the phone that films');
    return;
  }
  if (!input.network) return badInputField('network.host', 'Enter the camera address');
  if (input.kind === 'NVR_CHANNEL' && !input.network.channel) badInputField('network.channel', 'Choose the recorder channel');
}

const networkDoc = (network: z.output<typeof sourceSchema>['network']) =>
  network
    ? {
        ...network,
        onvif_port: network.onvif_port ?? null,
        channel: network.channel ?? null,
        codec: network.codec ?? '',
        width: network.width ?? null,
        height: network.height ?? null,
        fps: network.fps ?? null,
      }
    : null;

export async function pubOf(source: IVenueCameraSource) {
  return toSourcePub(source, await tableLabels([source]), new Date());
}

export const venueCameraService = {
  /** The venue's cameras, filtered All / Phones / IP, with a count for each tab. */
  async list(ctx: GraphQLContext, venueIdRaw: unknown, kindRaw: unknown, session: Session) {
    await assertAnyCameraEnabled();
    const venueId = parseInput(idField('Choose a venue'), venueIdRaw);
    const kind = parseInput(kindFilter, kindRaw) ?? 'ALL';
    const actor = await requireVenueActor(ctx, venueId, session, ['MANAGE_CAMERAS', 'CAMERA_REPORT']);
    const rows = await VenueCameraSourceModel.find({ venue_id: new Types.ObjectId(actor.venueId), active: true }).sort({ created_at: 1, _id: 1 });
    const visible = rows.filter((row) => seesSource(actor, row));
    const phones = visible.filter((row) => row.kind === 'PHONE');
    const network = visible.filter((row) => NETWORK_CAMERA_KINDS.includes(row.kind));
    const byKind: Record<(typeof KIND_FILTERS)[number], IVenueCameraSource[]> = { ALL: visible, PHONE: phones, IP: network };
    const shown = byKind[kind];
    const labels = await tableLabels(shown);
    const now = new Date();
    return {
      sources: shown.map((source) => toSourcePub(source, labels, now)),
      counts: { all: visible.length, phones: phones.length, ip: network.length },
    };
  },

  async get(ctx: GraphQLContext, idRaw: unknown, session: Session) {
    const { source } = await sourceFor(ctx, idRaw, session, ['MANAGE_CAMERAS', 'CAMERA_REPORT']);
    return pubOf(source);
  },

  /** Add a camera (no id) or change one. Making it the primary entry camera of its area takes that from any other. */
  async save(ctx: GraphQLContext, input: SourceInput, session: Session) {
    const parsed = parseInput(sourceSchema, input);
    await assertCameraKindEnabled(parsed.kind);
    checkKind(parsed);
    const actor = await requireVenueActor(ctx, parsed.venue_id, session, 'MANAGE_CAMERAS');
    const venueId = new Types.ObjectId(actor.venueId);
    const capture = await aiDevice(venueId, parsed.capture_device_id, 'capture_device_id');
    const processor = (await aiDevice(venueId, parsed.processor_device_id, 'processor_device_id')) ?? capture;
    const areaKey = parsed.area.toLowerCase();
    const primaryEntry = parsed.is_primary && parsed.purpose === 'ENTRY';
    const fields = {
      name: parsed.name,
      area: parsed.area,
      area_key: areaKey,
      kind: parsed.kind,
      purpose: parsed.purpose,
      capture_device_id: capture,
      processor_device_id: processor,
      network: networkDoc(parsed.network),
      is_primary: parsed.is_primary,
      primary_entry: primaryEntry,
    };
    const selfFilter = parsed.id ? { _id: { $ne: new Types.ObjectId(parsed.id) } } : {};
    if (primaryEntry) {
      await VenueCameraSourceModel.updateMany(
        { venue_id: venueId, area_key: areaKey, primary_entry: true, ...selfFilter },
        { $set: { is_primary: false, primary_entry: false } }
      );
    }
    try {
      const saved = parsed.id
        ? await VenueCameraSourceModel.findOneAndUpdate({ _id: new Types.ObjectId(parsed.id), venue_id: venueId, active: true }, { $set: fields }, { new: true })
        : await VenueCameraSourceModel.create({ ...fields, venue_id: venueId });
      if (!saved) return fail('NOT_FOUND', 'Camera not found');
      logs.server.info(CAMERA_LOG, parsed.id ? 'source-updated' : 'source-added', { venueId: actor.venueId, sourceId: saved._id.toHexString(), kind: parsed.kind });
      return pubOf(saved);
    } catch (error) {
      if (isDuplicateKey(error)) return fail('CONFLICT', 'Another camera just became the main entry camera of this area — try again');
      throw error;
    }
  },

  /** Take a camera away. Its counts stay in the reports. */
  async remove(ctx: GraphQLContext, idRaw: unknown, session: Session) {
    const { source, actor } = await sourceFor(ctx, idRaw, session, 'MANAGE_CAMERAS');
    await VenueCameraSourceModel.updateOne(
      { _id: source._id },
      { $set: { active: false, is_primary: false, primary_entry: false, counter_lease: null } }
    );
    logs.server.info(CAMERA_LOG, 'source-deleted', { venueId: actor.venueId, sourceId: source._id.toHexString() });
    return true;
  },
};
