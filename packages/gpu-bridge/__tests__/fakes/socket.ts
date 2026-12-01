import { createHash } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';

/** Just enough of a WebSocket server to say what ComfyUI says. Frames from the client are read only for a close. */

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const TEXT = 0x81;
const BINARY = 0x82;
const CLOSE = 0x88;

function frame(first: number, payload: Buffer): Buffer {
  if (payload.length < 126) return Buffer.concat([Buffer.from([first, payload.length]), payload]);
  if (payload.length < 65_536) {
    const head = Buffer.from([first, 126, 0, 0]);
    head.writeUInt16BE(payload.length, 2);
    return Buffer.concat([head, payload]);
  }
  const head = Buffer.alloc(10);
  head[0] = first;
  head[1] = 127;
  head.writeBigUInt64BE(BigInt(payload.length), 2);
  return Buffer.concat([head, payload]);
}

export class FakeSocket {
  constructor(
    private readonly stream: Duplex,
    readonly clientId: string
  ) {
    stream.on('data', (data: Buffer) => {
      if ((data[0] ?? 0) === CLOSE) stream.end(Buffer.from([CLOSE, 0]));
    });
    stream.on('error', () => undefined);
  }

  json(value: unknown): void {
    this.stream.write(frame(TEXT, Buffer.from(JSON.stringify(value))));
  }

  text(value: string): void {
    this.stream.write(frame(TEXT, Buffer.from(value)));
  }

  binary(value: Buffer): void {
    this.stream.write(frame(BINARY, value));
  }

  drop(): void {
    this.stream.destroy();
  }
}

export function accept(request: IncomingMessage, stream: Duplex): FakeSocket {
  const key = createHash('sha1')
    .update(`${request.headers['sec-websocket-key'] ?? ''}${GUID}`)
    .digest('base64');
  stream.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${key}\r\n\r\n`);
  return new FakeSocket(stream, new URL(request.url ?? '/', 'http://x').searchParams.get('clientId') ?? '');
}
