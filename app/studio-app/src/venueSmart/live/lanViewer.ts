import { VENUE_LIVE_LIMITS, venueLiveJpegUri, type ConnectVenueLan } from '@duncit/utils';

import { fireAndForget } from '@/utils/fire-and-forget';

import { lanSealOf } from './lanSeal';
import { packed, unpacker } from './packets';
import { chunkBytes, tcpSockets, type TcpConnection } from './tcp';

/** A sealed picture is a little longer than the picture. */
const PACKET_MAX = VENUE_LIVE_LIMITS.maxFrameBytes + 1_024;

/**
 * The watching phone's side of the venue's Wi-Fi: opens the camera phone
 * straight, says which camera, and shows what comes. `onClose` once it cannot
 * be reached, does not hold the key, or goes away.
 */
export const connectVenueLan: ConnectVenueLan<string> = (cameraId, target, handlers) => {
  let connection: TcpConnection | null = null;
  let over = false;
  const finish = () => {
    if (over) return;
    over = true;
    connection?.destroy();
    handlers.onClose();
  };

  const start = async () => {
    const tcp = tcpSockets();
    if (!tcp) throw new Error('no local sockets in this build');
    const seal = await lanSealOf(target.key);
    const hello = packed(await seal.sealText(cameraId));
    if (over) return;
    let open = false;
    // Each packet waits for the one before, so pictures are shown in order.
    let turn: Promise<void> = Promise.resolve();
    const take = async (sealed: Uint8Array) => {
      if (!open) {
        await seal.openText(sealed);
        open = true;
        if (!over) handlers.onOpen();
        return;
      }
      const base64 = await seal.openBase64(sealed);
      if (!over) handlers.onFrame(venueLiveJpegUri(base64));
    };
    const read = unpacker(PACKET_MAX, (sealed) => {
      turn = turn.then(() => take(sealed)).catch(finish);
    });
    const { host, port } = target;
    const opened = tcp.createConnection({ host, port }, () => {
      opened.write(hello);
    });
    connection = opened;
    opened.on('data', (chunk) => {
      if (!read(chunkBytes(chunk))) finish();
    });
    opened.on('error', finish);
    opened.on('close', finish);
  };
  fireAndForget(start().catch(finish));

  return () => {
    over = true;
    connection?.destroy();
  };
};
