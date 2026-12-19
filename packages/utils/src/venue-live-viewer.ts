import {
  VENUE_LIVE_EVENT,
  VENUE_LIVE_LIMITS,
  VENUE_LIVE_START,
  type VenueLanTarget,
  type VenueLivePath,
  type VenueLiveState,
  type VenueLiveStatus,
  type VenueLiveStopReason,
  type VenueLiveView,
  type VenueLiveWatchAnswer,
} from './venue-live';

type VenueLiveHandler = (...args: unknown[]) => void;

/** The slice of socket.io-client this needs, typed structurally (no dependency). */
export interface VenueLiveSocketLike {
  connected?: boolean;
  on(event: string, handler: VenueLiveHandler): unknown;
  off(event: string, handler: VenueLiveHandler): unknown;
  emit(event: string, ...args: unknown[]): unknown;
}

export interface VenueLanHandlers<Picture> {
  /** The camera's phone answered and proved it holds the key. */
  onOpen: () => void;
  onFrame: (picture: Picture) => void;
  /** It could not be reached, or the connection ended. */
  onClose: () => void;
}

/** Opens a camera's phone straight over the venue's Wi-Fi; answers how to close it. A browser has none. */
export type ConnectVenueLan<Picture> = (
  cameraId: string,
  target: VenueLanTarget,
  handlers: VenueLanHandlers<Picture>,
) => () => void;

export interface WatchVenueCameraOptions<Picture> {
  socket: VenueLiveSocketLike;
  cameraId: string;
  connectLan?: ConnectVenueLan<Picture> | null;
  /** A picture that came through Duncit as this surface shows it (see venueLiveBytes); null when it is not one. */
  read: (data: unknown) => Picture | null;
  onView: (view: VenueLiveView) => void;
  onFrame: (picture: Picture) => void;
}

export interface VenueCameraWatch {
  /** Ask again after it ended, or after joining the venue's Wi-Fi. */
  again: () => void;
  stop: () => void;
}

/** Binary as the platform's socket hands it out (an ArrayBuffer, or a view on one), as plain bytes. */
function venueLiveBytes(data: unknown): Uint8Array<ArrayBuffer> | null {
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (!ArrayBuffer.isView(data)) return null;
  return new Uint8Array(data.buffer as ArrayBuffer, data.byteOffset, data.byteLength);
}

const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Bytes as base64, for an image element that only takes text (the native apps). */
function venueLiveBase64(bytes: Uint8Array): string {
  // Past the end counts as zero: the last group is padded below.
  const byteAt = (at: number) => bytes[at] ?? 0;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += 3) {
    const left = bytes.length - i;
    const three = (byteAt(i) << 16) | (byteAt(i + 1) << 8) | byteAt(i + 2);
    const third = left > 1 ? BASE64.charAt((three >> 6) & 63) : '=';
    const fourth = left > 2 ? BASE64.charAt(three & 63) : '=';
    parts.push(BASE64.charAt(three >> 18) + BASE64.charAt((three >> 12) & 63) + third + fourth);
  }
  return parts.join('');
}

/** A JPEG's base64 as an image source. */
export const venueLiveJpegUri = (base64: string): string => `data:image/jpeg;base64,${base64}`;

/** A picture that came through Duncit as an image source; null when it is not binary. */
export function venueLivePictureUri(data: unknown): string | null {
  const bytes = venueLiveBytes(data);
  return bytes && venueLiveJpegUri(venueLiveBase64(bytes));
}

/**
 * Watches one camera. The venue's own Wi-Fi is tried first (when this surface
 * can), and Duncit passes the pictures on only when that does not answer and
 * the venue allows it. A path that goes quiet is left for the other one, and a
 * dropped connection is taken up again by itself.
 */
export function watchVenueCamera<Picture>({
  socket,
  cameraId,
  connectLan,
  read,
  onView,
  onFrame,
}: WatchVenueCameraOptions<Picture>): VenueCameraWatch {
  let view = VENUE_LIVE_START;
  let state: VenueLiveState | null = null;
  /** The Wi-Fi attempt in use; an older one finds itself replaced and says nothing more. */
  let lan: { close: () => void } | null = null;
  /** The key of a camera phone this Wi-Fi did not reach: not tried again until something changes. */
  let unreachable: string | null = null;
  let relaying = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;

  const show = (status: VenueLiveStatus, path: VenueLivePath | null) => {
    if (view.status === status && view.path === path) return;
    view = { status, path };
    onView(view);
  };

  const relay = (on: boolean) => {
    if (relaying === on) return;
    relaying = on;
    socket.emit(VENUE_LIVE_EVENT.RELAY, { camera_id: cameraId, on });
  };

  const dropLan = () => {
    const old = lan;
    lan = null;
    old?.close();
  };

  const leavePath = () => {
    clearTimeout(timer);
    dropLan();
  };

  const arrived = (path: VenueLivePath, picture: Picture, onStale: () => void) => {
    clearTimeout(timer);
    timer = setTimeout(onStale, VENUE_LIVE_LIMITS.staleMs);
    show('live', path);
    onFrame(picture);
  };

  const takeServer = () => {
    leavePath();
    if (!state?.relay_allowed) {
      show('needsWifi', null);
      return;
    }
    show('loading', 'SERVER');
    relay(true);
  };

  const takeLan = (target: VenueLanTarget, connect: ConnectVenueLan<Picture>) => {
    show('loading', 'LAN');
    relay(false);
    const attempt = { close: () => undefined as void };
    lan = attempt;
    const fail = () => {
      if (lan !== attempt) return;
      unreachable = target.key;
      takeServer();
    };
    timer = setTimeout(fail, VENUE_LIVE_LIMITS.lanWaitMs);
    attempt.close = connect(cameraId, target, {
      onOpen: () => {
        if (lan !== attempt) return;
        clearTimeout(timer);
        timer = setTimeout(fail, VENUE_LIVE_LIMITS.staleMs);
      },
      onFrame: (picture) => {
        if (lan === attempt) arrived('LAN', picture, fail);
      },
      onClose: fail,
    });
    // It failed before it could even answer how to close it.
    if (lan !== attempt) attempt.close();
  };

  const follow = (next: VenueLiveState) => {
    const before = state;
    state = next;
    if (!next.online) {
      leavePath();
      relay(false);
      show('cameraOff', null);
      return;
    }
    const samePlace = before?.online && before.lan?.key === next.lan?.key && before.relay_allowed === next.relay_allowed;
    if (samePlace) return;
    leavePath();
    if (next.lan && connectLan && next.lan.key !== unreachable) takeLan(next.lan, connectLan);
    else takeServer();
  };

  const end = (reason: VenueLiveStopReason) => {
    leavePath();
    state = null;
    relaying = false;
    show(reason, null);
  };

  const ask = () => {
    leavePath();
    state = null;
    relaying = false;
    unreachable = null;
    show('connecting', null);
    socket.emit(VENUE_LIVE_EVENT.WATCH, { camera_id: cameraId }, (answer: VenueLiveWatchAnswer) => {
      if (stopped) return;
      if (answer.ok) follow(answer.state);
      else end(answer.reason);
    });
  };

  const onConnect = () => ask();
  const onLost = () => {
    leavePath();
    state = null;
    relaying = false;
    show('offline', null);
  };
  // What the server sends on these events is its own typed answer (venueLive.socket).
  const onState: VenueLiveHandler = (sent) => {
    const next = sent as VenueLiveState;
    // A state for another camera, or one that crossed with the end of watching, says nothing here.
    if (next.camera_id === cameraId && state) follow(next);
  };
  const onStopped: VenueLiveHandler = (sent) => {
    const event = sent as { camera_id: string; reason: VenueLiveStopReason };
    if (event.camera_id === cameraId) end(event.reason);
  };
  const onRelayed: VenueLiveHandler = (id, data) => {
    const picture = id === cameraId && relaying ? read(data) : null;
    if (picture !== null) arrived('SERVER', picture, () => show('loading', 'SERVER'));
  };

  const listeners: readonly [string, VenueLiveHandler][] = [
    ['connect', onConnect],
    ['disconnect', onLost],
    ['connect_error', onLost],
    [VENUE_LIVE_EVENT.STATE, onState],
    [VENUE_LIVE_EVENT.STOPPED, onStopped],
    [VENUE_LIVE_EVENT.FRAME, onRelayed],
  ];
  for (const [event, handler] of listeners) socket.on(event, handler);
  if (socket.connected) ask();

  return {
    again: () => {
      if (socket.connected) ask();
    },
    stop: () => {
      stopped = true;
      leavePath();
      for (const [event, handler] of listeners) socket.off(event, handler);
      socket.emit(VENUE_LIVE_EVENT.UNWATCH, { camera_id: cameraId });
    },
  };
}
