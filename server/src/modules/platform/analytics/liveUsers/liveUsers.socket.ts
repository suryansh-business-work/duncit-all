import { getIo, type AuthedSocket } from '@realtime/io';
import { logs } from '@observability/log';
import { UserModel } from '@modules/access/user/user.model';
import { AppSessionModel } from '../appSession.model';
import { LIVE_USERS } from '../entity/users.data';
import { ACTIVE_WINDOW_MINUTES } from './liveUsers.active';
import { LIVE_CACHE_MS, resetLiveCache } from './liveUsers.dashboard';
import { LIVE_READ_ROLES } from './liveLink.service';

/**
 * Live signal for the Real-Time Users dashboard.
 *
 * A signed-in screen asks to watch (`live_users:watch`); only a socket whose
 * verified roles include a dashboard role joins the room. While anyone is
 * watching, a cheap fingerprint (live accounts, newest sign-up, sessions
 * active now) is read every LIVE_CACHE_MS; when it moves the room gets
 * `live_users:changed` and each screen re-reads over GraphQL, where its own
 * role and scope are checked again. The socket carries a signal, never a
 * figure, so a screen can only ever see what its GraphQL reading allows.
 *
 * Screens opened through a share link have no session and so no socket; they
 * re-read on a timer instead.
 */

export const LIVE_ROOM = 'admin:live-users';
export const LIVE_CHANGED = 'live_users:changed';

let timer: NodeJS.Timeout | null = null;
let lastFingerprint = '';

export async function fingerprint(now = new Date()): Promise<string> {
  const [accounts, newest, active] = await Promise.all([
    UserModel.countDocuments(LIVE_USERS),
    UserModel.findOne(LIVE_USERS).sort({ 'metadata.created_at': -1 }).select('_id').lean<{ _id: unknown }>(),
    AppSessionModel.countDocuments({
      started_at: { $gte: new Date(now.getTime() - 24 * 3_600_000) },
      ended_at: { $gte: new Date(now.getTime() - ACTIVE_WINDOW_MINUTES * 60_000) },
    }),
  ]);
  return `${accounts}:${newest ? String(newest._id) : ''}:${active}`;
}

/** The screens fall back to their own timer, so a failed read costs freshness, not the page. */
const logTickFailure = (error: unknown) => logs.server.error('liveUsers.socket', 'tick', { error, msg: 'Live users fingerprint read failed' });

const watchers = () => getIo().sockets.adapter.rooms.get(LIVE_ROOM)?.size ?? 0;

/** One tick: tell the room when the fingerprint moved. Stops itself when nobody is left watching. */
export async function tick(): Promise<void> {
  if (watchers() === 0) {
    stopTicker();
    return;
  }
  try {
    const next = await fingerprint();
    if (next !== lastFingerprint) {
      lastFingerprint = next;
      // The kept readings predate the change: drop them so every screen's re-read is fresh.
      resetLiveCache();
      getIo().to(LIVE_ROOM).emit(LIVE_CHANGED, { at: new Date().toISOString() });
    }
  } catch (error) {
    logTickFailure(error);
  }
}

function startTicker(): void {
  if (timer) return;
  timer = setInterval(() => {
    tick().catch(logTickFailure);
  }, LIVE_CACHE_MS);
  timer.unref?.();
}

export function stopTicker(): void {
  if (timer) clearInterval(timer);
  timer = null;
  lastFingerprint = '';
}

type Ack = (answer: { ok: boolean; error?: string }) => void;
const reply = (ack: unknown, answer: { ok: boolean; error?: string }) => {
  if (typeof ack === 'function') (ack as Ack)(answer);
};

export function attachLiveUsersHandlers(): void {
  getIo().on('connection', (socket: AuthedSocket) => {
    socket.on('live_users:watch', (_payload: unknown, ack?: unknown) => {
      const allowed = (socket.roles ?? []).some((role) => LIVE_READ_ROLES.includes(role));
      if (!allowed) {
        reply(ack, { ok: false, error: 'FORBIDDEN' });
        return;
      }
      socket.join(LIVE_ROOM);
      startTicker();
      reply(ack, { ok: true });
    });
    socket.on('live_users:unwatch', (_payload: unknown, ack?: unknown) => {
      socket.leave(LIVE_ROOM);
      reply(ack, { ok: true });
    });
  });
}
