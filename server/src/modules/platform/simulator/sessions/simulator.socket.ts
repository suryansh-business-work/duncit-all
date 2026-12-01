import { logs } from '@observability/log';
import { getIo, type AuthedSocket } from '@realtime/io';
import { applyLiveInput, watchable, type LiveClient } from './simulatorLive.access';
import { liveHub, liveRoom } from './simulatorLive';

type Ack = (answer: { ok: boolean; code: string }) => void;

/** Wires the live view to the socket server. Every decision is made in simulatorLive.access. */
export function attachSimulatorHandlers(): void {
  getIo().on('connection', (socket: AuthedSocket) => {
    const client: LiveClient = { token: String(socket.handshake.auth?.token ?? ''), actor: null, checkedAt: 0 };
    const watching = new Set<string>();

    const leave = (sessionId: string): void => {
      if (!watching.delete(sessionId)) return;
      liveHub.unwatch(sessionId, socket.id);
    };

    socket.on('simulator:watch', (raw: unknown, ack?: Ack) => {
      watchable(client, raw)
        .then(async (sessionId) => {
          if (!sessionId) return ack?.({ ok: false, code: 'FORBIDDEN' });
          await socket.join(liveRoom(sessionId));
          watching.add(sessionId);
          liveHub.watch(sessionId, socket.id);
          return ack?.({ ok: true, code: '' });
        })
        .catch(() => ack?.({ ok: false, code: 'SESSION_ENDED' }));
    });

    socket.on('simulator:unwatch', (raw: { session_id?: unknown }) => {
      const sessionId = String(raw?.session_id ?? '');
      leave(sessionId);
      Promise.resolve(socket.leave(liveRoom(sessionId))).catch(() => undefined);
    });

    socket.on('simulator:input', (raw: unknown, ack?: Ack) => {
      applyLiveInput(client, raw)
        .then((code) => ack?.({ ok: code === 'OK', code }))
        .catch((error: unknown) => {
          logs.server.debug('simulator', 'input', { error });
          ack?.({ ok: false, code: 'FAILED' });
        });
    });

    socket.on('disconnect', () => {
      for (const sessionId of watching) leave(sessionId);
    });
  });
}
