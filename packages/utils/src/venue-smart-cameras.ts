/**
 * Venue Smart's cameras as the owner sets them up — what each kind, purpose and
 * state is called, which ones the flags allow, the on-device AI settings, and
 * the geometry of a door's counting line and a table's zone — shared by the
 * Venue Studio app and the Partners portal. Framework-free: copy KEYS only;
 * each surface picks its own icons and colours.
 *
 * A network camera is only an address on the venue's own network: its
 * username and password stay on the phone that opens it, and nothing here can
 * carry one. Values that flow back into a GraphQL variable keep the caller's
 * own type (a surface whose codegen emits enums gets its enum values back).
 */
import { VENUE_SMART_FLAGS, venueCameraFlag, type VenueCameraKind, type VenueSmartFlagKey } from './venue-smart-flags';

type IsOn = (flag: VenueSmartFlagKey) => boolean;

/** Mirrors the server enums VenueCameraPurpose, VenueCameraStatus and VenueCountingLineSide. */
export type VenueSmartCameraPurpose = 'ENTRY' | 'TABLES';
export type VenueSmartCameraStatus = 'ONLINE' | 'PAUSED' | 'OFFLINE' | 'LOST';
export type VenueSmartLineSide = 'LEFT' | 'RIGHT';
/** A camera's state as the owner reads it: the server's, SETUP while it has nothing to count by, or STARTING until its first count. */
export type VenueSmartShownStatus<S extends string = VenueSmartCameraStatus> = S | 'SETUP' | 'STARTING';

/** A choice's words: its name and one line on what picking it means. */
export interface VenueSmartChoiceCopy {
  labelKey: string;
  hintKey: string;
}

/**
 * A camera's state in plain words. OFFLINE and LOST read differently on
 * purpose: OFFLINE is the connection to the camera gone, LOST is the
 * connection up but no picture coming through. SETUP is a camera that works
 * but has no door line or table box yet, so nothing is counted; STARTING is
 * one that is set up and has not been heard from yet.
 */
export const VENUE_CAMERA_STATUS_COPY: Readonly<Record<VenueSmartShownStatus, VenueSmartChoiceCopy>> = {
  ONLINE: { labelKey: 'venueSmartCameras.cameras.status.online', hintKey: 'venueSmartCameras.cameras.status.onlineHint' },
  PAUSED: { labelKey: 'venueSmartCameras.cameras.status.paused', hintKey: 'venueSmartCameras.cameras.status.pausedHint' },
  OFFLINE: { labelKey: 'venueSmartCameras.cameras.status.offline', hintKey: 'venueSmartCameras.cameras.status.offlineHint' },
  LOST: { labelKey: 'venueSmartCameras.cameras.status.lost', hintKey: 'venueSmartCameras.cameras.status.lostHint' },
  SETUP: { labelKey: 'venueSmartCameras.cameras.status.setup', hintKey: 'venueSmartCameras.cameras.status.setupHint' },
  STARTING: { labelKey: 'venueSmartCameras.cameras.status.starting', hintKey: 'venueSmartCameras.cameras.status.startingHint' },
};

/** How often an open camera page asks again how the camera is doing. */
export const VENUE_CAMERA_REFRESH_MS = 15_000;

/**
 * The state to show for a camera. A phone only counts (and only reports its
 * state) once the camera has its door line or a table box, so until then
 * "Connection lost" would be wrong: the camera works, it is waiting for its
 * set-up. Nor is a connection lost that was never there: a camera just set up
 * is starting. A pause and a lost picture are still said as they are.
 */
export function venueCameraShownStatus<S extends string>(camera: {
  readonly status: S;
  readonly purpose: string;
  readonly counting_line?: unknown;
  readonly table_zones: readonly unknown[];
  readonly last_heartbeat_at?: string | null;
}): VenueSmartShownStatus<S> {
  const ready = camera.purpose === 'ENTRY' ? Boolean(camera.counting_line) : camera.table_zones.length > 0;
  if (!ready && (camera.status === 'OFFLINE' || camera.status === 'ONLINE')) return 'SETUP';
  return camera.status === 'OFFLINE' && !camera.last_heartbeat_at ? 'STARTING' : camera.status;
}

/** What the add flow's first step offers: this phone, another phone, or a camera on the network. */
export type VenueAddCameraKind<K extends string = VenueCameraKind> = 'THIS_PHONE' | K;

export const VENUE_CAMERA_KIND_COPY: Readonly<Record<VenueAddCameraKind, VenueSmartChoiceCopy>> = {
  THIS_PHONE: { labelKey: 'venueSmartCameras.cameras.kinds.thisPhone', hintKey: 'venueSmartCameras.cameras.kinds.thisPhoneHint' },
  PHONE: { labelKey: 'venueSmartCameras.cameras.kinds.phone', hintKey: 'venueSmartCameras.cameras.kinds.phoneQrHint' },
  IP: { labelKey: 'venueSmartCameras.cameras.kinds.ip', hintKey: 'venueSmartCameras.cameras.kinds.ipHint' },
  RTSP: { labelKey: 'venueSmartCameras.cameras.kinds.rtsp', hintKey: 'venueSmartCameras.cameras.kinds.rtspHint' },
  NVR_CHANNEL: { labelKey: 'venueSmartCameras.cameras.kinds.nvr', hintKey: 'venueSmartCameras.cameras.kinds.nvrHint' },
};

/** A camera kind's name, e.g. "Another phone" or "DVR / NVR channel". */
export const venueCameraKindLabelKey = (kind: VenueAddCameraKind): string => VENUE_CAMERA_KIND_COPY[kind].labelKey;

const ADD_KINDS: readonly VenueAddCameraKind[] = ['THIS_PHONE', 'PHONE', 'IP', 'RTSP', 'NVR_CHANNEL'];

/** The kinds the add flow offers, in order: only kinds whose flag is on. "This phone" is a phone camera too. */
export const venueAddCameraKinds = (isOn: IsOn): VenueAddCameraKind[] =>
  ADD_KINDS.filter((kind) => isOn(venueCameraFlag(kind === 'THIS_PHONE' ? 'PHONE' : kind)));

/** True for a camera reached over the venue's network (IP, RTSP, a recorder channel). */
export const isVenueNetworkCameraKind = <K extends string>(kind: VenueAddCameraKind<K> | null): kind is K =>
  kind !== null && kind !== 'THIS_PHONE' && kind !== 'PHONE';

const PURPOSE_FLAG: Readonly<Record<VenueSmartCameraPurpose, VenueSmartFlagKey>> = {
  ENTRY: VENUE_SMART_FLAGS.FOOTFALL,
  TABLES: VENUE_SMART_FLAGS.TABLE_MONITORING,
};

export const VENUE_CAMERA_PURPOSE_COPY: Readonly<Record<VenueSmartCameraPurpose, VenueSmartChoiceCopy>> = {
  ENTRY: { labelKey: 'venueSmartCameras.cameras.purposes.door', hintKey: 'venueSmartCameras.cameras.purposes.doorHint' },
  TABLES: { labelKey: 'venueSmartCameras.cameras.purposes.tables', hintKey: 'venueSmartCameras.cameras.purposes.tablesHint' },
};

/** What a camera watches, e.g. "Door". */
export const venueCameraPurposeLabelKey = (purpose: VenueSmartCameraPurpose): string => VENUE_CAMERA_PURPOSE_COPY[purpose].labelKey;

/** What a camera may watch: a door (counts people) or tables, each only while its counting is on. */
export const venueCameraPurposes = (isOn: IsOn): VenueSmartCameraPurpose[] =>
  (['ENTRY', 'TABLES'] as const).filter((purpose) => isOn(PURPOSE_FLAG[purpose]));

/** How often the phone looks, in plain words: the server takes 5, 10 or 15 checks a second. */
export const VENUE_CAMERA_SPEEDS: readonly { fps: number; labelKey: string }[] = [
  { fps: 5, labelKey: 'venueSmartCameras.cameras.settings.speedLow' },
  { fps: 10, labelKey: 'venueSmartCameras.cameras.settings.speedNormal' },
  { fps: 15, labelKey: 'venueSmartCameras.cameras.settings.speedHigh' },
];

/** The on-device AI's four switches, in the order they are shown. */
export type VenueCameraSwitch = 'sync_counts_only' | 'auto_reconnect' | 'save_clips' | 'microphone';

export const VENUE_CAMERA_SWITCHES: readonly (VenueSmartChoiceCopy & { key: VenueCameraSwitch })[] = [
  { key: 'sync_counts_only', labelKey: 'venueSmartCameras.cameras.settings.countsOnly', hintKey: 'venueSmartCameras.cameras.settings.countsOnlyHint' },
  { key: 'auto_reconnect', labelKey: 'venueSmartCameras.cameras.settings.reconnect', hintKey: 'venueSmartCameras.cameras.settings.reconnectHint' },
  { key: 'save_clips', labelKey: 'venueSmartCameras.cameras.settings.clips', hintKey: 'venueSmartCameras.cameras.settings.clipsHint' },
  { key: 'microphone', labelKey: 'venueSmartCameras.cameras.settings.microphone', hintKey: 'venueSmartCameras.cameras.settings.microphoneHint' },
];

/** What a saved network camera carries (the server's own copy: never a username or a password). */
export interface VenueCameraNetworkLike<Codec extends string = string> {
  host: string;
  port?: number | null;
  path?: string | null;
  onvif_port?: number | null;
  channel?: number | null;
  recorder_name?: string | null;
  profile?: string | null;
  codec?: Codec | null;
  width?: number | null;
  height?: number | null;
  fps?: number | null;
}

/** What a rename sends back of a saved camera, with the caller's own kind and purpose values. */
export interface RenamableVenueCamera<
  K extends string = string,
  P extends string = string,
  Codec extends string = string,
> {
  id: string;
  venue_id: string;
  area: string;
  kind: K;
  purpose: P;
  is_primary: boolean;
  capture_device_id?: string | null;
  processor_device_id?: string | null;
  network?: VenueCameraNetworkLike<Codec> | null;
}

/** A saved network part as an input: only its own fields (a client's `__typename` stays behind). */
export function venueCameraNetworkInput<Codec extends string>(network: VenueCameraNetworkLike<Codec>) {
  return {
    host: network.host,
    port: network.port,
    path: network.path,
    onvif_port: network.onvif_port,
    channel: network.channel,
    recorder_name: network.recorder_name,
    profile: network.profile,
    codec: network.codec,
    width: network.width,
    height: network.height,
    fps: network.fps,
  };
}

/**
 * A saved camera sent back unchanged but for its name — what a rename saves.
 * The network part is the server's own copy, so nothing the owner did not touch moves.
 */
export function renamedVenueCameraInput<K extends string, P extends string, Codec extends string>(
  camera: RenamableVenueCamera<K, P, Codec>,
  name: string,
) {
  return {
    id: camera.id,
    venue_id: camera.venue_id,
    name,
    area: camera.area,
    kind: camera.kind,
    purpose: camera.purpose,
    capture_device_id: camera.capture_device_id,
    processor_device_id: camera.processor_device_id,
    network: camera.network ? venueCameraNetworkInput(camera.network) : camera.network,
    is_primary: camera.is_primary,
  };
}

/** A saved door camera sent back as the main camera of its door, the one its visitor numbers come from; nothing else moves. */
export const mainVenueCameraInput = <K extends string, P extends string, Codec extends string>(
  camera: RenamableVenueCamera<K, P, Codec> & Readonly<{ name: string }>,
) => ({ ...renamedVenueCameraInput(camera, camera.name), is_primary: true });

/** A point on the camera's picture, in fractions of it (0 to 1), as the server stores lines and zones. */
export interface VenueFramePoint {
  x: number;
  y: number;
}

/** A counting line shorter than this (in picture widths) cannot tell in from out — the server's own limit. */
export const VENUE_LINE_MIN_LENGTH = 0.05;
/** A zone narrower or shorter than this is a slip of the finger, not a table. */
export const VENUE_ZONE_MIN_SIZE = 0.03;
/** Both sides of a counting line. */
export const VENUE_LINE_SIDES: readonly VenueSmartLineSide[] = ['LEFT', 'RIGHT'];

export const clampToFrame = (value: number): number => Math.min(1, Math.max(0, value));

/** Four decimals: finer than any picture, and short on the wire. */
const tidy = (value: number): number => Math.round(clampToFrame(value) * 10_000) / 10_000;

export const tidyFramePoint = (point: VenueFramePoint): VenueFramePoint => ({ x: tidy(point.x), y: tidy(point.y) });

export const frameLineLength = (a: VenueFramePoint, b: VenueFramePoint): number => Math.hypot(b.x - a.x, b.y - a.y);

/**
 * Where to mark one side of the line: a little off its middle, on that side.
 * LEFT is the left-hand side walking from the first point to the second, in
 * the picture's own axes (y grows downwards) — the on-device counter reads the
 * stored side the same way.
 */
export function lineSideMarker(a: VenueFramePoint, b: VenueFramePoint, side: VenueSmartLineSide, offset = 0.12): VenueFramePoint {
  const length = frameLineLength(a, b);
  const sign = side === 'LEFT' ? 1 : -1;
  const normal = { x: (b.y - a.y) / length, y: -(b.x - a.x) / length };
  return {
    x: clampToFrame((a.x + b.x) / 2 + sign * offset * normal.x),
    y: clampToFrame((a.y + b.y) / 2 + sign * offset * normal.y),
  };
}

/** The other side of the line, picked from the caller's own two `sides`. */
export function otherVenueLineSide<S extends string>(side: S, sides: readonly S[]): S {
  return sides.find((each) => each !== side) ?? side;
}

/** A rectangle dragged corner to corner, as the four-corner zone the server takes (clockwise from top left). */
export function frameRectPolygon(a: VenueFramePoint, b: VenueFramePoint): VenueFramePoint[] {
  const left = Math.min(a.x, b.x);
  const right = Math.max(a.x, b.x);
  const top = Math.min(a.y, b.y);
  const bottom = Math.max(a.y, b.y);
  return [
    { x: left, y: top },
    { x: right, y: top },
    { x: right, y: bottom },
    { x: left, y: bottom },
  ].map(tidyFramePoint);
}

/** The box around a zone, to draw it. */
export function framePolygonBounds(polygon: readonly VenueFramePoint[]): { x: number; y: number; width: number; height: number } {
  const xs = polygon.map((point) => point.x);
  const ys = polygon.map((point) => point.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

/** True when a dragged rectangle is big enough to be a table. */
export const isUsableFrameZone = (a: VenueFramePoint, b: VenueFramePoint): boolean =>
  Math.abs(b.x - a.x) >= VENUE_ZONE_MIN_SIZE && Math.abs(b.y - a.y) >= VENUE_ZONE_MIN_SIZE;

/** A table a zone can be drawn for. */
export interface VenueZoneTable {
  id: string;
  label: string;
}

/** A table's zone in the zone editor: its box, and its waiting times when it already had some. */
export interface EditableTableZone {
  table_id: string;
  label: string;
  polygon: VenueFramePoint[];
  occupied_after_sec?: number;
  vacant_after_sec?: number;
}

/** A saved zone as the server sends it. */
export interface SavedTableZoneLike {
  table_id: string;
  table_label: string;
  polygon: readonly VenueFramePoint[];
  occupied_after_sec: number;
  vacant_after_sec: number;
}

/**
 * A camera's saved table zones as the zone editors (web and native) start
 * from: a table keeps its waiting times when its box is redrawn, and each
 * point is copied plain (no `__typename`) so it can be sent straight back.
 */
export const editableTableZones = (zones: readonly SavedTableZoneLike[]): EditableTableZone[] =>
  zones.map((zone) => ({
    table_id: zone.table_id,
    label: zone.table_label,
    polygon: zone.polygon.map(({ x, y }) => ({ x, y })),
    occupied_after_sec: zone.occupied_after_sec,
    vacant_after_sec: zone.vacant_after_sec,
  }));
