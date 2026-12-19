/**
 * Venue Smart's live view: the venue's owner, or a manager device, watching a
 * camera that runs on another phone. The camera phone's pictures go straight
 * over the venue's own Wi-Fi when both are on it; otherwise the server passes
 * them on in memory. No picture is ever stored or logged.
 *
 * The apps read the same names and limits from `@duncit/utils` venue-live.ts;
 * the venueLive.mirror unit test pins the two in step.
 */

export const VENUE_LIVE_NAMESPACE = '/venue-live';

export const VENUE_LIVE_MODES = ['AUTO', 'LOCAL_ONLY', 'OFF'] as const;
export type VenueLiveMode = (typeof VENUE_LIVE_MODES)[number];
export const VENUE_LIVE_DEFAULT_MODE: VenueLiveMode = 'AUTO';

/** The mode as the venue's change log words it. */
export const VENUE_LIVE_MODE_NAMES: Readonly<Record<VenueLiveMode, string>> = {
  AUTO: 'Same Wi-Fi first, then the internet',
  LOCAL_ONLY: 'Same Wi-Fi only',
  OFF: 'Off',
};

export const VENUE_LIVE_EVENT = {
  WATCH: 'watch',
  UNWATCH: 'unwatch',
  RELAY: 'relay',
  STATE: 'state',
  STOPPED: 'stopped',
  PUBLISH: 'publish',
  UNPUBLISH: 'unpublish',
  DEMAND: 'demand',
  FRAME: 'frame',
} as const;

export const VENUE_LIVE_LIMITS = {
  maxFrameBytes: 250_000,
  relayFps: 4,
  lanFps: 8,
  watchMs: 10 * 60_000,
  maxViewers: 4,
  lanWaitMs: 4_000,
  staleMs: 8_000,
} as const;

/** Cameras one connection may run or watch: an AI processor runs a few, a screen shows one. */
export const VENUE_LIVE_MAX_PER_SOCKET = 8;
/** How often a running connection is checked again: a removed device, a plan that ended, a deleted camera. */
export const VENUE_LIVE_RECHECK_MS = 30_000;

export type VenueLiveStopReason = 'off' | 'refused' | 'busy' | 'timeUp' | 'gone';

export const LIVE_LOG = 'venue-live';
