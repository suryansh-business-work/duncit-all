import type { Socket } from 'socket.io';
import { z } from 'zod';
import { resolveAuthUser } from '@context';
import { isLanHost } from '@modules/venues/venueCamera/venueCamera.validate';
import { openDeviceSession } from '@modules/venues/venueDevice/venueDevice.session';
import { idField, sessionArg } from '@modules/venues/venueDevice/venueSmart.shared';
import { logs } from '@observability/log';
import { getIo, limitSocketOpens } from '@realtime/io';
import { inSequence } from '@utils/in-sequence';
import { mayPublish, mayWatch, stopReasonOf, type LiveCaller } from './venueLive.access';
import {
  LIVE_LOG,
  VENUE_LIVE_EVENT,
  VENUE_LIVE_LIMITS,
  VENUE_LIVE_NAMESPACE,
  VENUE_LIVE_RECHECK_MS,
  type VenueLiveStopReason,
} from './venueLive.constants';
import { venueLiveHub, type LivePeer } from './venueLive.hub';

/**
 * The live view's socket, on its own namespace: chat and the rest share the
 * default one, which only takes a Duncit session, while a camera phone has
 * nothing but its device session.
 */

const cameraField = idField('Choose a camera');
const cameraSchema = z.object({ camera_id: cameraField });
const relaySchema = cameraSchema.extend({ on: z.boolean() });
const publishSchema = cameraSchema.extend({
  lan: z
    .object({
      host: z.ipv4().refine(isLanHost),
      port: z.number().int().min(1).max(65535),
      key: z.hex().length(64),
    })
    .nullish(),
});

type Ack = (answer: unknown) => void;
const replyTo = (ack: unknown): Ack => (typeof ack === 'function' ? (ack as Ack) : () => undefined);

/** A signed-in person or a paired device, or the reason the connection is refused. */
async function identify(socket: Socket): Promise<LiveCaller> {
  const auth = socket.handshake.auth as { token?: unknown; deviceSession?: unknown };
  const deviceSession = sessionArg(auth.deviceSession);
  if (deviceSession) {
    await openDeviceSession(deviceSession);
    return { user: null, deviceSession };
  }
  const user = await resolveAuthUser(`Bearer ${sessionArg(auth.token) ?? ''}`);
  if (!user) throw new Error('UNAUTHENTICATED');
  return { user, deviceSession: null };
}

const peerOf = (socket: Socket): LivePeer => ({
  id: socket.id,
  get open() {
    return socket.connected;
  },
  send: (event, ...args) => {
    socket.emit(event, ...args);
  },
  sendPicture: (cameraId, jpeg) => {
    socket.volatile.emit(VENUE_LIVE_EVENT.FRAME, cameraId, jpeg);
  },
});

async function watch(peer: LivePeer, caller: LiveCaller, raw: unknown, reply: Ack) {
  const asked = cameraSchema.safeParse(raw);
  if (!asked.success) return reply({ ok: false, reason: 'gone' });
  const cameraId = asked.data.camera_id;
  const no = (reason: VenueLiveStopReason) => {
    venueLiveHub.unwatch(peer, cameraId);
    reply({ ok: false, reason });
  };
  try {
    const { venueId, mode } = await mayWatch(caller, cameraId);
    if (mode === 'OFF') return no('off');
    const state = venueLiveHub.canWatch(peer, cameraId) ? venueLiveHub.watch(peer, cameraId, venueId, mode) : null;
    if (!state) return no('busy');
    logs.server.info(LIVE_LOG, 'watch', { venueId, cameraId, by: caller.user ? 'OWNER' : 'DEVICE' });
    return reply({ ok: true, state });
  } catch (error) {
    logs.server.info(LIVE_LOG, 'watch-refused', { cameraId, error });
    return no(stopReasonOf(error));
  }
}

async function publish(peer: LivePeer, caller: LiveCaller, raw: unknown, reply: Ack) {
  const asked = publishSchema.safeParse(raw);
  if (!asked.success) return reply({ ok: false, reason: 'gone' });
  const { camera_id: cameraId, lan } = asked.data;
  try {
    await mayPublish(caller, cameraId);
    // The phone dropped off meanwhile, and may be back on a new connection: that one keeps the camera.
    if (!peer.open) return;
    return reply(venueLiveHub.publish(peer, cameraId, lan ?? null) ? { ok: true } : { ok: false, reason: 'busy' });
  } catch (error) {
    logs.server.info(LIVE_LOG, 'publish-refused', { cameraId, error });
    venueLiveHub.unpublish(peer, cameraId);
    return reply({ ok: false, reason: stopReasonOf(error) });
  }
}

/** Why watching must end now, or null to go on. */
async function whyStop(peer: LivePeer, caller: LiveCaller, cameraId: string): Promise<VenueLiveStopReason | null> {
  if ((venueLiveHub.watchedFor(peer, cameraId) ?? 0) >= VENUE_LIVE_LIMITS.watchMs) return 'timeUp';
  try {
    const { mode } = await mayWatch(caller, cameraId);
    return mode === 'OFF' ? 'off' : null;
  } catch (error) {
    return stopReasonOf(error);
  }
}

/** The same questions again while a connection lasts: a device removed, a plan that ended, a camera deleted, time up. */
export async function recheck(peer: LivePeer, caller: LiveCaller) {
  const { running, watching } = venueLiveHub.camerasOf(peer);
  await inSequence([...watching], async (cameraId) => {
    const reason = await whyStop(peer, caller, cameraId);
    if (reason) venueLiveHub.unwatch(peer, cameraId, reason);
  });
  await inSequence([...running], async (cameraId) => {
    try {
      await mayPublish(caller, cameraId);
    } catch (error) {
      venueLiveHub.unpublish(peer, cameraId);
      peer.send(VENUE_LIVE_EVENT.STOPPED, { camera_id: cameraId, reason: stopReasonOf(error) });
    }
  });
}

function connected(socket: Socket) {
  const peer = peerOf(socket);
  const caller = socket.data.caller as LiveCaller;
  // One ask after the other: a screen closed, or a phone gone, while its ask was still being
  // checked must not end up watching or running the camera after all.
  let turn: Promise<unknown> = Promise.resolve();
  const inTurn = (act: () => unknown) => {
    turn = turn.then(act, act);
  };
  const forCamera = (act: (cameraId: string) => void) => (raw: unknown) => {
    const asked = cameraSchema.safeParse(raw);
    if (asked.success) act(asked.data.camera_id);
  };
  socket.on(VENUE_LIVE_EVENT.WATCH, (raw: unknown, ack: unknown) => inTurn(() => watch(peer, caller, raw, replyTo(ack))));
  socket.on(VENUE_LIVE_EVENT.UNWATCH, forCamera((cameraId) => inTurn(() => venueLiveHub.unwatch(peer, cameraId))));
  socket.on(VENUE_LIVE_EVENT.PUBLISH, (raw: unknown, ack: unknown) => inTurn(() => publish(peer, caller, raw, replyTo(ack))));
  socket.on(VENUE_LIVE_EVENT.UNPUBLISH, forCamera((cameraId) => inTurn(() => venueLiveHub.unpublish(peer, cameraId))));
  socket.on(VENUE_LIVE_EVENT.RELAY, (raw: unknown) => {
    const asked = relaySchema.safeParse(raw);
    if (asked.success) venueLiveHub.relay(peer, asked.data.camera_id, asked.data.on);
  });
  socket.on(VENUE_LIVE_EVENT.FRAME, (cameraId: unknown, jpeg: unknown) => {
    if (typeof cameraId === 'string' && Buffer.isBuffer(jpeg)) venueLiveHub.picture(peer, cameraId, jpeg);
  });
  const timer = setInterval(() => {
    recheck(peer, caller).catch((error: unknown) => logs.server.error(LIVE_LOG, 'recheck', { error }));
  }, VENUE_LIVE_RECHECK_MS);
  socket.on('disconnect', () => {
    clearInterval(timer);
    inTurn(() => venueLiveHub.leave(peer));
  });
}

export function attachVenueLiveHandlers() {
  const namespace = getIo().of(VENUE_LIVE_NAMESPACE);
  namespace.use(limitSocketOpens);
  namespace.use((socket, next) => {
    identify(socket)
      .then((caller) => {
        socket.data.caller = caller;
        next();
      })
      .catch(() => next(new Error('UNAUTHENTICATED')));
  });
  namespace.on('connection', connected);
}
