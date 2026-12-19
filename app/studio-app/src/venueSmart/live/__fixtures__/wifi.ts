type Handler = (...args: unknown[]) => void;

/** One end of a connection on the test's Wi-Fi; what it writes reaches the other end in small pieces. */
export class FakeConnection {
  readonly handlers = new Map<string, Handler>();
  other: FakeConnection | null = null;
  destroyed = false;
  /** Written pictures whose bytes have not left yet (a slow phone). */
  readonly waiting: (() => void)[] = [];
  slow = false;

  on(event: string, handler: Handler) {
    this.handlers.set(event, handler);
    return this;
  }

  emit(event: string, ...args: unknown[]) {
    this.handlers.get(event)?.(...args);
  }

  write(bytes: Uint8Array, _encoding?: unknown, sent: () => void = () => undefined) {
    const { other } = this;
    for (let at = 0; at < bytes.byteLength; at += 700)
      other?.emit('data', bytes.slice(at, at + 700));
    if (this.slow) this.waiting.push(sent);
    else sent();
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.emit('close');
    this.other?.destroy();
  }
}

/** The listening side: a port, whoever connects, and how it can fail to open. */
export class FakeServer {
  readonly handlers = new Map<string, Handler>();
  closed = false;

  constructor(
    private readonly wifi: FakeWifi,
    readonly welcome: (connection: FakeConnection) => void,
  ) {}

  on(event: string, handler: Handler) {
    this.handlers.set(event, handler);
    return this;
  }

  listen(_options: { port: number; host: string }, ready: () => void) {
    if (this.wifi.broken) this.handlers.get('error')?.(new Error(this.wifi.broken));
    else ready();
  }

  address() {
    return this.wifi.noAddress ? null : { port: this.wifi.port };
  }

  close() {
    this.closed = true;
  }
}

/** The venue's Wi-Fi in memory, in the shape react-native-tcp-socket has at run time. */
export class FakeWifi {
  readonly port = 45_678;
  broken = '';
  noAddress = false;
  server: FakeServer | null = null;
  /** Both ends of each connection, newest last. */
  readonly cameraSide: FakeConnection[] = [];
  readonly viewerSide: FakeConnection[] = [];

  createServer = (welcome: (connection: FakeConnection) => void) => {
    this.server = new FakeServer(this, welcome);
    return this.server;
  };

  createConnection = ({ port }: { host: string; port: number }, connected: () => void) => {
    const [viewer, camera] = [new FakeConnection(), new FakeConnection()];
    this.viewerSide.push(viewer);
    const { server } = this;
    queueMicrotask(() => {
      if (!server || port !== this.port) {
        viewer.emit('error', new Error('ECONNREFUSED'));
        return;
      }
      viewer.other = camera;
      camera.other = viewer;
      this.cameraSide.push(camera);
      server.welcome(camera);
      connected();
    });
    return viewer;
  };
}
