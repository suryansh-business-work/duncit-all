import { VENUE_LIVE_EVENT, VENUE_LIVE_LIMITS, VENUE_LIVE_MAX_PER_SOCKET, type VenueLiveMode, type VenueLiveStopReason } from './venueLive.constants';

/** A connection, as far as the hub needs one. */
export interface LivePeer {
  readonly id: string;
  /** False once it has closed. */
  readonly open: boolean;
  send(event: string, ...args: unknown[]): void;
  /** A picture: dropped rather than queued when the connection is slow. */
  sendPicture(cameraId: string, jpeg: Buffer): void;
}

export interface LanTarget {
  host: string;
  port: number;
  key: string;
}

interface Runner {
  peer: LivePeer;
  lan: LanTarget | null;
  lastPictureAt: number;
}

interface Viewer {
  peer: LivePeer;
  venueId: string;
  mode: VenueLiveMode;
  relay: boolean;
  since: number;
}

/** A picture that comes faster than twice the agreed rate is not passed on. */
const MIN_PICTURE_GAP_MS = 1000 / (VENUE_LIVE_LIMITS.relayFps * 2);

/**
 * Who runs which camera and who is watching it, in this server's memory. It
 * decides nothing about permission (venueLive.access does, before every call
 * here and again while watching goes on); it only joins the two sides and
 * hands a picture on to the viewers that asked for it through the server.
 */
export class VenueLiveHub {
  private readonly runners = new Map<string, Runner>();
  private readonly viewers = new Map<string, Map<string, Viewer>>();
  private readonly running = new Map<string, Set<string>>();

  constructor(private readonly now: () => number = Date.now) {}

  private viewersOf(cameraId: string): Map<string, Viewer> {
    return this.viewers.get(cameraId) ?? new Map();
  }

  private stateFor(cameraId: string, viewer: Viewer) {
    const runner = this.runners.get(cameraId);
    return { camera_id: cameraId, online: runner !== undefined, relay_allowed: viewer.mode === 'AUTO', lan: runner?.lan ?? null };
  }

  private tellViewers(cameraId: string) {
    for (const viewer of this.viewersOf(cameraId).values()) viewer.peer.send(VENUE_LIVE_EVENT.STATE, this.stateFor(cameraId, viewer));
  }

  /** Tells the camera phone how many watch and whether it must send pictures here, so it films for nobody. */
  private tellRunner(cameraId: string) {
    const viewers = [...this.viewersOf(cameraId).values()];
    this.runners.get(cameraId)?.peer.send(VENUE_LIVE_EVENT.DEMAND, {
      camera_id: cameraId,
      watching: viewers.length,
      relay: viewers.some((viewer) => viewer.relay),
    });
  }

  /** A camera phone runs this camera. False when it already runs as many as one connection may. */
  publish(peer: LivePeer, cameraId: string, lan: LanTarget | null): boolean {
    const mine = this.running.get(peer.id) ?? new Set<string>();
    if (!mine.has(cameraId) && mine.size >= VENUE_LIVE_MAX_PER_SOCKET) return false;
    const before = this.runners.get(cameraId);
    if (before && before.peer.id !== peer.id) this.running.get(before.peer.id)?.delete(cameraId);
    this.runners.set(cameraId, { peer, lan, lastPictureAt: 0 });
    this.running.set(peer.id, mine.add(cameraId));
    this.tellViewers(cameraId);
    this.tellRunner(cameraId);
    return true;
  }

  unpublish(peer: LivePeer, cameraId: string) {
    if (this.runners.get(cameraId)?.peer.id !== peer.id) return;
    this.runners.delete(cameraId);
    this.running.get(peer.id)?.delete(cameraId);
    this.tellViewers(cameraId);
  }

  /** Starts watching: the camera's state, or null when as many as may are watching it already. */
  watch(peer: LivePeer, cameraId: string, venueId: string, mode: VenueLiveMode) {
    const viewers = this.viewersOf(cameraId);
    if (!viewers.has(peer.id) && viewers.size >= VENUE_LIVE_LIMITS.maxViewers) return null;
    const viewer: Viewer = { peer, venueId, mode, relay: false, since: this.now() };
    viewers.set(peer.id, viewer);
    this.viewers.set(cameraId, viewers);
    this.tellRunner(cameraId);
    return this.stateFor(cameraId, viewer);
  }

  /** Stops watching; with a reason when it was not the viewer's own choice. */
  unwatch(peer: LivePeer, cameraId: string, reason?: VenueLiveStopReason) {
    const viewers = this.viewersOf(cameraId);
    if (!viewers.delete(peer.id)) return;
    if (viewers.size === 0) this.viewers.delete(cameraId);
    if (reason) peer.send(VENUE_LIVE_EVENT.STOPPED, { camera_id: cameraId, reason });
    this.tellRunner(cameraId);
  }

  /** How long this connection has watched the camera, or null when it does not. */
  watchedFor(peer: LivePeer, cameraId: string): number | null {
    const viewer = this.viewersOf(cameraId).get(peer.id);
    return viewer ? this.now() - viewer.since : null;
  }

  /** A viewer asks for the pictures through the server, or says it no longer needs them here. */
  relay(peer: LivePeer, cameraId: string, on: boolean) {
    const viewer = this.viewersOf(cameraId).get(peer.id);
    if (!viewer) return;
    viewer.relay = on && viewer.mode === 'AUTO';
    this.tellRunner(cameraId);
  }

  /** The venue changed how pictures may travel: everyone watching one of its cameras follows at once. */
  setMode(venueId: string, mode: VenueLiveMode) {
    for (const [cameraId, viewers] of this.viewers) {
      for (const viewer of viewers.values()) {
        if (viewer.venueId !== venueId || viewer.mode === mode) continue;
        if (mode === 'OFF') {
          this.unwatch(viewer.peer, cameraId, 'off');
          continue;
        }
        viewer.mode = mode;
        viewer.relay = viewer.relay && mode === 'AUTO';
        viewer.peer.send(VENUE_LIVE_EVENT.STATE, this.stateFor(cameraId, viewer));
        this.tellRunner(cameraId);
      }
    }
  }

  /** One picture from the phone that runs the camera, handed to the viewers that asked for it here. Nothing keeps it. */
  picture(peer: LivePeer, cameraId: string, jpeg: Buffer) {
    const runner = this.runners.get(cameraId);
    if (runner?.peer.id !== peer.id || jpeg.length === 0 || jpeg.length > VENUE_LIVE_LIMITS.maxFrameBytes) return;
    const now = this.now();
    if (now - runner.lastPictureAt < MIN_PICTURE_GAP_MS) return;
    runner.lastPictureAt = now;
    for (const viewer of this.viewersOf(cameraId).values()) if (viewer.relay) viewer.peer.sendPicture(cameraId, jpeg);
  }

  /** The cameras this connection runs, and the ones it watches. */
  camerasOf(peer: LivePeer): { running: string[]; watching: string[] } {
    return {
      running: [...(this.running.get(peer.id) ?? [])],
      watching: [...this.viewers].filter(([, viewers]) => viewers.has(peer.id)).map(([cameraId]) => cameraId),
    };
  }

  /** Whether this connection may watch the camera too: asking again for one it watches takes no new place. */
  canWatch(peer: LivePeer, cameraId: string): boolean {
    const { watching } = this.camerasOf(peer);
    return watching.includes(cameraId) || watching.length < VENUE_LIVE_MAX_PER_SOCKET;
  }

  /** The connection closed. */
  leave(peer: LivePeer) {
    const { running, watching } = this.camerasOf(peer);
    for (const cameraId of running) this.unpublish(peer, cameraId);
    for (const cameraId of watching) this.unwatch(peer, cameraId);
    this.running.delete(peer.id);
  }
}

export const venueLiveHub = new VenueLiveHub();
