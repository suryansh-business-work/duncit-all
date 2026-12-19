/**
 * Venue Smart's live view: the owner (or a manager device) watching a camera
 * that runs on another phone. The picture comes straight from that phone over
 * the venue's own Wi-Fi when both are on it, else through Duncit. Nothing is
 * recorded anywhere.
 *
 * The protocol's names and limits, shared by every screen that shows a camera
 * and by the camera phone itself. Mirror of the server's
 * `venueLive.constants.ts`, pinned to it by the server's venueLive.mirror unit
 * test. Framework-free: copy KEYS only.
 */

/** The socket.io namespace the live view talks on. */
export const VENUE_LIVE_NAMESPACE = '/venue-live';

/** Mirrors the server enum VenueLiveMode. */
export type VenueLiveMode = 'AUTO' | 'LOCAL_ONLY' | 'OFF';

/** What a venue may choose, with its words. */
export const VENUE_LIVE_MODE_COPY: Readonly<Record<VenueLiveMode, { labelKey: string; hintKey: string }>> = {
  AUTO: { labelKey: 'venueSmartCameras.live.mode.auto', hintKey: 'venueSmartCameras.live.mode.autoHint' },
  LOCAL_ONLY: { labelKey: 'venueSmartCameras.live.mode.local', hintKey: 'venueSmartCameras.live.mode.localHint' },
  OFF: { labelKey: 'venueSmartCameras.live.mode.off', hintKey: 'venueSmartCameras.live.mode.offHint' },
};

/** The camera the live view opens on: the first one that runs right now, else the first one there is. */
export const firstLiveCamera = <C extends { status: string }>(cameras: readonly C[]): C | undefined =>
  cameras.find((camera) => camera.status === 'ONLINE') ?? cameras[0];

/** The event names, both ways. */
export const VENUE_LIVE_EVENT = {
  /** Viewer: start (answers VenueLiveWatchAnswer) and stop watching a camera; ask for pictures through Duncit, or not. */
  WATCH: 'watch',
  UNWATCH: 'unwatch',
  RELAY: 'relay',
  /** To the viewer: the camera's state changed; watching ended. */
  STATE: 'state',
  STOPPED: 'stopped',
  /** Camera phone: this camera runs here (or no longer does). */
  PUBLISH: 'publish',
  UNPUBLISH: 'unpublish',
  /** To the camera phone: how many watch, and whether any needs pictures through Duncit. */
  DEMAND: 'demand',
  /** One picture: (camera id, JPEG bytes). Camera phone to server, and server to viewer. */
  FRAME: 'frame',
} as const;

export const VENUE_LIVE_LIMITS = {
  /** The biggest picture the server passes on. */
  maxFrameBytes: 250_000,
  /** Pictures a second: through Duncit, and over the venue's own Wi-Fi. */
  relayFps: 4,
  lanFps: 8,
  /** Watching stops by itself after this long, so a forgotten screen does not use the phone's battery and data. */
  watchMs: 10 * 60_000,
  maxViewers: 4,
  /** How long the venue's Wi-Fi gets to answer before the picture is asked for through Duncit. */
  lanWaitMs: 4_000,
  /** No picture for this long: say so, and leave a Wi-Fi path that went quiet. */
  staleMs: 8_000,
} as const;

/** Where the camera phone can be reached on the venue's Wi-Fi, and the one-session key its pictures are locked with. */
export interface VenueLanTarget {
  host: string;
  port: number;
  /** 64 hex characters: a fresh 256-bit key each time the camera starts. Only people allowed to watch are given it. */
  key: string;
}

/** A watched camera, as the server tells the viewer. */
export interface VenueLiveState {
  camera_id: string;
  /** The camera's phone is running it right now. */
  online: boolean;
  /** Pictures may go through Duncit when the Wi-Fi path does not work. */
  relay_allowed: boolean;
  lan: VenueLanTarget | null;
}

/** Why watching was refused or ended. */
export type VenueLiveStopReason = 'off' | 'refused' | 'busy' | 'timeUp' | 'gone';

export type VenueLiveWatchAnswer = { ok: true; state: VenueLiveState } | { ok: false; reason: VenueLiveStopReason };

export interface VenueLiveDemand {
  camera_id: string;
  /** Phones and browsers watching this camera. */
  watching: number;
  /** At least one of them needs pictures through Duncit. */
  relay: boolean;
}

/** How the pictures arrive. */
export type VenueLivePath = 'LAN' | 'SERVER';

/**
 * - `connecting`: asking Duncit about the camera;
 * - `cameraOff`: the camera's phone is not running it;
 * - `loading`: a path is chosen, no picture yet;
 * - `live`: pictures are coming;
 * - `needsWifi`: only the venue's Wi-Fi is allowed, and this phone is not on it;
 * - `offline`: this phone cannot reach Duncit;
 * - the rest: why watching ended (VenueLiveStopReason).
 */
export type VenueLiveStatus = 'connecting' | 'cameraOff' | 'loading' | 'live' | 'needsWifi' | 'offline' | VenueLiveStopReason;

export interface VenueLiveView {
  status: VenueLiveStatus;
  path: VenueLivePath | null;
}

export const VENUE_LIVE_START: VenueLiveView = { status: 'connecting', path: null };

const STATUS = 'venueSmartCameras.live.status';

/** The line under the picture for each state. */
export const VENUE_LIVE_STATUS_KEY: Readonly<Record<VenueLiveStatus, string>> = {
  connecting: `${STATUS}.connecting`,
  cameraOff: `${STATUS}.cameraOff`,
  loading: `${STATUS}.loading`,
  live: `${STATUS}.live`,
  needsWifi: `${STATUS}.needsWifi`,
  offline: `${STATUS}.offline`,
  off: `${STATUS}.off`,
  refused: `${STATUS}.refused`,
  busy: `${STATUS}.busy`,
  timeUp: `${STATUS}.timeUp`,
  gone: `${STATUS}.gone`,
};

/** "Same Wi-Fi" or "Over the internet", beside the live picture. */
export const VENUE_LIVE_PATH_KEY: Readonly<Record<VenueLivePath, string>> = {
  LAN: 'venueSmartCameras.live.path.lan',
  SERVER: 'venueSmartCameras.live.path.server',
};

const RETRYABLE: ReadonlySet<VenueLiveStatus> = new Set(['needsWifi', 'off', 'busy', 'timeUp', 'refused']);

/** True when the person can ask again: "Watch again" under the picture. The other states change by themselves. */
export const canWatchVenueCameraAgain = (status: VenueLiveStatus): boolean => RETRYABLE.has(status);

/** True while the screen should show a spinner rather than a reason. */
export const isVenueLiveWaiting = (status: VenueLiveStatus): boolean => status === 'connecting' || status === 'loading';
