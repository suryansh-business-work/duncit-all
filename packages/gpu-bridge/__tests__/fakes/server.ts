import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Duplex } from 'node:stream';

/** A server on loopback that can be taken down and brought back on the same port. */
export abstract class LoopbackServer {
  private server: Server | null = null;
  private readonly open = new Set<Duplex>();
  private port = 0;

  get url(): string {
    return `http://127.0.0.1:${this.port}`;
  }

  protected abstract handle(request: IncomingMessage, response: ServerResponse, body: Buffer): void | Promise<void>;
  protected upgrade(_request: IncomingMessage, stream: Duplex): void {
    stream.destroy();
  }

  async start(): Promise<this> {
    const server = createServer((request, response) => {
      const parts: Buffer[] = [];
      request.on('data', (part: Buffer) => parts.push(part));
      request.on('end', () => {
        Promise.resolve(this.handle(request, response, Buffer.concat(parts))).catch((error: unknown) => response.writeHead(599).end(String(error)));
      });
    });
    server.on('upgrade', (request, stream) => this.upgrade(request, stream));
    server.on('connection', (stream) => {
      this.open.add(stream);
      stream.on('close', () => this.open.delete(stream));
    });
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(this.port, '127.0.0.1', resolve);
    });
    this.port = (server.address() as AddressInfo).port;
    this.server = server;
    return this;
  }

  async stop(): Promise<void> {
    for (const stream of this.open) stream.destroy();
    const { server } = this;
    this.server = null;
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

export function sendJson(response: ServerResponse, value: unknown, status = 200): void {
  response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(value));
}

export const parse = (body: Buffer): Record<string, unknown> => (body.length > 0 ? (JSON.parse(body.toString('utf8')) as Record<string, unknown>) : {});

/** Wait for something to be true, or fail saying what never was. */
export async function until(what: string, ready: () => boolean, ms = 5000): Promise<void> {
  const end = Date.now() + ms;
  while (!ready()) {
    if (Date.now() > end) throw new Error(`Never happened: ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}
