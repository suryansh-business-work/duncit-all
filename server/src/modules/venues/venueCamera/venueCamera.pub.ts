import type { Types } from 'mongoose';
import { iso } from '@modules/venues/venueDevice/venueSmart.shared';
import { VenueTableModel } from '@modules/venues/venueTable/venueTable.model';
import type { IVenueCameraSource } from './venueCameraSource.model';

/** A camera source as the cameras screen and the camera phone read it. Nothing in it signs in to a camera. */

const idOf = (id: Types.ObjectId | null) => (id ? id.toHexString() : null);

/** Each zone's table label, read once for a page of sources. */
export async function tableLabels(sources: readonly Pick<IVenueCameraSource, 'table_zones'>[]): Promise<Map<string, string>> {
  const ids = sources.flatMap((source) => source.table_zones.map((zone) => zone.table_id));
  if (ids.length === 0) return new Map();
  const tables = await VenueTableModel.find({ _id: { $in: ids } }).select('label').lean();
  return new Map(tables.map((table) => [table._id.toHexString(), table.label]));
}

/** The counter lease while it lasts; null once it has run out. */
export const liveLease = (source: Pick<IVenueCameraSource, 'counter_lease'>, now: Date) =>
  source.counter_lease && source.counter_lease.until > now ? source.counter_lease : null;

/**
 * The state the venue reads. A phone that counts keeps renewing its counter,
 * so an ONLINE camera whose counter has run out is one whose phone went away
 * without saying so (switched off, out of battery, no internet).
 */
export const heardStatus = (source: Pick<IVenueCameraSource, 'status' | 'counter_lease'>, now: Date) =>
  source.status === 'ONLINE' && !liveLease(source, now) ? 'OFFLINE' : source.status;

export const toSourcePub = (source: IVenueCameraSource, labels: ReadonlyMap<string, string>, now: Date) => ({
  id: source._id.toHexString(),
  venue_id: source.venue_id.toHexString(),
  name: source.name,
  area: source.area,
  kind: source.kind,
  purpose: source.purpose,
  capture_device_id: idOf(source.capture_device_id),
  processor_device_id: idOf(source.processor_device_id),
  network: source.network
    ? {
        host: source.network.host,
        port: source.network.port,
        path: source.network.path,
        onvif_port: source.network.onvif_port,
        channel: source.network.channel,
        recorder_name: source.network.recorder_name,
        profile: source.network.profile,
        codec: source.network.codec || null,
        width: source.network.width,
        height: source.network.height,
        fps: source.network.fps,
      }
    : null,
  counting_line: source.counting_line
    ? {
        x1: source.counting_line.x1,
        y1: source.counting_line.y1,
        x2: source.counting_line.x2,
        y2: source.counting_line.y2,
        in_side: source.counting_line.in_side,
      }
    : null,
  is_primary: source.is_primary,
  table_zones: source.table_zones.map((zone) => ({
    table_id: zone.table_id.toHexString(),
    table_label: labels.get(zone.table_id.toHexString()) ?? '',
    polygon: zone.polygon.map((corner) => ({ x: corner.x, y: corner.y })),
    occupied_after_sec: zone.occupied_after_sec,
    vacant_after_sec: zone.vacant_after_sec,
  })),
  settings: {
    fps: source.settings.fps,
    save_clips: source.settings.save_clips,
    microphone: source.settings.microphone,
    auto_reconnect: source.settings.auto_reconnect,
    sync_counts_only: source.settings.sync_counts_only,
  },
  status: heardStatus(source, now),
  last_heartbeat_at: iso(source.last_heartbeat_at),
  counter_device_id: liveLease(source, now)?.device_id.toHexString() ?? null,
  counter_until: iso(liveLease(source, now)?.until),
  created_at: source.created_at.toISOString(),
});
