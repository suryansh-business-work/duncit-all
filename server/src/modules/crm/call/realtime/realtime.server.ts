import type { Server as HttpServer, IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocketServer, type WebSocket } from 'ws';
import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import { logs } from '@observability/log';
import { isTerminalStatus } from '../call.twiml';
import { verifyStreamToken, type StreamKind } from '../vobiz/vobiz.calls';
import { AiCallSession } from './ai.session';
import { ListenSession } from './listen.session';

/**
 * The WebSocket Vobiz streams a call's audio to: `/vobiz/stream?token=…`.
 *
 * Vobiz's handshake carries no signature and no headers of ours, so the only
 * credential is the token in the URL: signed by this server for one call and
 * one kind of session (AI or LISTEN), good for minutes. A token for a call
 * that has already ended opens nothing. socket.io keeps its own path; every
 * other upgrade is left alone.
 */

export const STREAM_PATH = '/vobiz/stream';
/** Plenty for a 40 ms audio frame in base64; anything bigger is not Vobiz. */
const MAX_FRAME_BYTES = 256 * 1024;

interface LiveStream {
  ws: WebSocket;
  session: AiCallSession | ListenSession;
}

const active = new Map<string, LiveStream>();

/** How many call audio streams this server holds right now. */
export const liveStreamCount = (): number => active.size;

function reject(socket: Duplex, status: number): void {
  socket.write(`HTTP/1.1 ${status} ${status === 401 ? 'Unauthorized' : 'Gone'}\r\nConnection: close\r\n\r\n`);
  socket.destroy();
}

/** Who a stream request is for, when its token holds and the call is still live. */
export async function admitStream(rawUrl: string): Promise<{ logId: string; kind: StreamKind } | null | 'ENDED'> {
  const [pathname, query = ''] = rawUrl.split('?');
  if (pathname !== STREAM_PATH) return null;
  const named = verifyStreamToken(new URLSearchParams(query).get('token') ?? '');
  if (!named) return null;
  const log = await communicationLogService.get(named.logId).catch(() => null);
  if (log?.type !== 'CALL' || isTerminalStatus(log.status)) return 'ENDED';
  return named;
}

function startSession(ws: WebSocket, logId: string, kind: StreamKind): void {
  // One session per call: a reconnect replaces the old stream.
  active.get(logId)?.ws.terminate();
  const session = kind === 'AI' ? new AiCallSession(ws, logId) : new ListenSession(ws, logId);
  active.set(logId, { ws, session });
  ws.on('close', () => {
    if (active.get(logId)?.ws === ws) active.delete(logId);
  });
}

export function attachCallStreamServer(httpServer: HttpServer): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_FRAME_BYTES, perMessageDeflate: false });
  httpServer.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    if (!req.url?.startsWith(STREAM_PATH)) return;
    admitStream(req.url)
      .then((admitted) => {
        if (admitted === null) return reject(socket, 401);
        if (admitted === 'ENDED') return reject(socket, 410);
        wss.handleUpgrade(req, socket, head, (ws) => startSession(ws, admitted.logId, admitted.kind));
      })
      .catch((error: unknown) => {
        logs.server.error('vobiz', 'stream-upgrade', { error, msg: 'Could not open a call audio stream' });
        reject(socket, 410);
      });
  });
  return wss;
}
