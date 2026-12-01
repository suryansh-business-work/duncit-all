import { lookup as dnsLookup } from 'node:dns/promises';
import http from 'node:http';
import net from 'node:net';
import type { Duplex } from 'node:stream';
import { HostRules, isPrivateAddress } from './hosts.ts';

/**
 * The only way out of a simulator browser.
 *
 * Every connection a page makes — navigations, redirects, sub-resources,
 * WebSockets, loopback — goes through this proxy, so the allowlist holds even
 * where Playwright's request interception does not look (a redirect is not
 * intercepted again; a WebSocket is not intercepted at all).
 *
 * The name is resolved HERE and the connection is made to the address that was
 * checked, so a DNS answer that changes between the check and the connect
 * (rebinding) cannot point the browser at this network.
 */

export interface EgressDecision {
  host: string;
  port: number;
  allowed: boolean;
  reason: 'ALLOWED' | 'HOST' | 'PORT' | 'PRIVATE_ADDRESS' | 'DNS';
}

export interface EgressOptions {
  hosts: readonly string[];
  allowPrivateNetwork: boolean;
  onDecision: (decision: EgressDecision) => void;
  lookup?: (host: string) => Promise<readonly { address: string }[]>;
}

const HTTPS_PORT = 443;
const CONNECT_TIMEOUT_MS = 15_000;
const FORBIDDEN = 'HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n';

const resolveAll = (host: string): Promise<readonly { address: string }[]> => dnsLookup(host, { all: true, verbatim: true });

export class EgressProxy {
  private readonly options: EgressOptions;
  private readonly rules: HostRules;
  private readonly server: http.Server;
  private readonly sockets = new Set<Duplex>();

  constructor(options: EgressOptions) {
    this.options = options;
    this.rules = new HostRules(options.hosts);
    this.server = http.createServer((req, res) => {
      this.forward(req, res).catch(() => refuse(res));
    });
    this.server.on('connect', (req: http.IncomingMessage, socket: Duplex, head: Buffer) => {
      this.tunnel(String(req.url), socket, head).catch(() => socket.destroy());
    });
  }

  /** Listens on loopback, on a port of the kernel's choosing. */
  async start(): Promise<string> {
    await new Promise<void>((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(0, '127.0.0.1', resolve);
    });
    const { port } = this.server.address() as net.AddressInfo;
    return `http://127.0.0.1:${port}`;
  }

  async close(): Promise<void> {
    for (const socket of this.sockets) socket.destroy();
    this.server.closeAllConnections();
    await new Promise<void>((resolve) => {
      this.server.close(() => resolve());
    });
  }

  /** The checked address to connect to; null when this destination is refused. */
  async vet(host: string, port: number): Promise<string | null> {
    const decide = (reason: EgressDecision['reason']): void => {
      this.options.onDecision({ host, port, allowed: reason === 'ALLOWED', reason });
    };
    const { allowPrivateNetwork, lookup = resolveAll } = this.options;
    if (!this.rules.allows(host)) {
      decide('HOST');
      return null;
    }
    if (!allowPrivateNetwork && port !== HTTPS_PORT) {
      decide('PORT');
      return null;
    }
    const addresses = await lookup(host).catch(() => []);
    const first = addresses[0];
    if (!first) {
      decide('DNS');
      return null;
    }
    if (!allowPrivateNetwork && addresses.some((entry) => isPrivateAddress(entry.address))) {
      decide('PRIVATE_ADDRESS');
      return null;
    }
    decide('ALLOWED');
    return first.address;
  }

  private track(socket: Duplex): void {
    this.sockets.add(socket);
    socket.once('close', () => this.sockets.delete(socket));
    socket.on('error', () => socket.destroy());
  }

  private async tunnel(target: string, client: Duplex, head: Buffer): Promise<void> {
    this.track(client);
    const split = target.lastIndexOf(':');
    const port = Number(target.slice(split + 1));
    const address = split > 0 ? await this.vet(target.slice(0, split), port) : null;
    // The session may have closed while the name was being looked up.
    if (client.destroyed) return;
    if (!address) {
      client.end(FORBIDDEN);
      return;
    }
    const upstream = net.connect({ host: address, port, timeout: CONNECT_TIMEOUT_MS });
    this.track(upstream);
    upstream.once('connect', () => {
      upstream.setTimeout(0);
      client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      upstream.write(head);
      upstream.pipe(client);
      client.pipe(upstream);
    });
    upstream.once('timeout', () => upstream.destroy());
    // What it sent before it closed is still on its way to the browser.
    upstream.once('close', () => client.end(() => client.destroy()));
    client.once('close', () => upstream.destroy());
  }

  /** Plain http only ever reaches a LOCAL application; everything else is https, which tunnels. */
  private async forward(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    const url = new URL(String(req.url));
    const port = Number(url.port || 80);
    const address = url.protocol === 'http:' ? await this.vet(url.hostname, port) : null;
    if (!address) {
      refuse(res);
      return;
    }
    const upstream = http.request(
      { host: address, port, method: req.method, path: url.pathname + url.search, headers: { ...req.headers, host: url.host } },
      (answer) => {
        res.writeHead(Number(answer.statusCode), answer.headers);
        // An answer cut short must not leave the page waiting for the rest.
        answer.on('error', () => refuse(res));
        answer.pipe(res);
      },
    );
    upstream.on('error', () => refuse(res));
    req.pipe(upstream);
  }
}

function refuse(res: http.ServerResponse): void {
  if (res.headersSent) {
    res.destroy();
    return;
  }
  res.writeHead(403, { 'content-type': 'text/plain', connection: 'close' });
  res.end('Blocked by the simulator');
}
