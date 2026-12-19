import { logs } from '@duncit/logs';
import { VENUE_LIVE_LIMITS } from '@duncit/utils';

import { toErrorMessage } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';

import type { LanSeal } from './lanSeal';
import { packed, unpacker } from './packets';
import { chunkBytes, tcpSockets, type TcpConnection } from './tcp';

/** A sealed camera id is far shorter than this: anything longer is not a Duncit phone. */
const HELLO_MAX = 256;
/** How long a connection may stay silent before it is closed. */
export const HELLO_WAIT_MS = 5_000;

export interface LanServer {
  port: number;
  /** Phones on this Wi-Fi taking this camera's pictures now. */
  viewers: (cameraId: string) => number;
  send: (cameraId: string, jpeg: Uint8Array) => void;
  close: () => void;
}

interface Viewer {
  cameraId: string;
  connection: TcpConnection;
  /** The last picture has not left yet: this one is skipped, so a slow phone sees fewer, never older, pictures. */
  busy: boolean;
}

/**
 * The camera phone's side of the venue's Wi-Fi: phones that know the key say
 * which camera they want and get its pictures, sealed. `onChange` is called
 * when somebody starts or stops. Null in a build without native sockets.
 */
export async function startLanServer(
  seal: LanSeal,
  onChange: () => void,
): Promise<LanServer | null> {
  const tcp = tcpSockets();
  if (!tcp) return null;
  let viewers: Viewer[] = [];
  const connections = new Set<TcpConnection>();

  const welcome = async (connection: TcpConnection, hello: Uint8Array) => {
    const cameraId = await seal.openText(hello);
    const answer = await seal.sealText(cameraId);
    // It left while its hello was being read, or enough phones watch already.
    if (!connections.has(connection) || viewers.length >= VENUE_LIVE_LIMITS.maxViewers) {
      connection.destroy();
      return;
    }
    connection.write(packed(answer));
    viewers.push({ cameraId, connection, busy: false });
    onChange();
  };

  const server = tcp.createServer((connection) => {
    connections.add(connection);
    let greeted = false;
    const silence = setTimeout(() => connection.destroy(), HELLO_WAIT_MS);
    const read = unpacker(HELLO_MAX, (hello) => {
      if (greeted) return;
      greeted = true;
      clearTimeout(silence);
      // A hello sealed with another key: not a phone Duncit let in.
      fireAndForget(welcome(connection, hello).catch(() => connection.destroy()));
    });
    connection.on('data', (chunk) => {
      if (!read(chunkBytes(chunk))) connection.destroy();
    });
    connection.on('error', () => connection.destroy());
    connection.on('close', () => {
      clearTimeout(silence);
      connections.delete(connection);
      const before = viewers.length;
      viewers = viewers.filter((viewer) => viewer.connection !== connection);
      if (viewers.length !== before) onChange();
    });
  });

  const port = await new Promise<number | null>((resolve) => {
    server.on('error', (error: unknown) => {
      logs.mobileApp.warn('venue-smart', 'lanServer', { message: toErrorMessage(error) });
      resolve(null);
    });
    server.listen({ port: 0, host: '0.0.0.0' }, () => resolve(server.address()?.port ?? null));
  });
  if (port === null) return null;

  return {
    port,
    viewers: (cameraId) => viewers.filter((viewer) => viewer.cameraId === cameraId).length,
    send: (cameraId, jpeg) => {
      const ready = viewers.filter((viewer) => viewer.cameraId === cameraId && !viewer.busy);
      if (ready.length === 0) return;
      for (const viewer of ready) viewer.busy = true;
      fireAndForget(
        seal.seal(jpeg).then((sealed) => {
          const packet = packed(sealed);
          for (const viewer of ready) {
            viewer.connection.write(packet, undefined, () => {
              viewer.busy = false;
            });
          }
        }),
      );
    },
    close: () => {
      server.close();
      for (const connection of connections) connection.destroy();
    },
  };
}
