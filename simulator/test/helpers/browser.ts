import { EventEmitter } from 'node:events';
import type { Browser } from 'playwright-core';
import { vi } from 'vitest';
import { GUARD_FLAG } from '../../src/browser/pageGuard.ts';
import { runInPage } from './page.ts';

export interface ScreencastOptions {
  size: { width: number; height: number };
  quality: number;
  fps: number;
  onFrame: (frame: { data: Buffer }) => void;
}

interface FakeFrame {
  url: () => string;
  parentFrame: () => FakeFrame | null;
}

/** A browser tab: its address, whether its guard answers, and the picture it paints. */
export class FakePage extends EventEmitter {
  address = 'about:blank';
  heading = 'Duncit';
  closed = false;
  /** What the page answers when it is asked whether the guard is running. */
  guard = true;
  private readonly owner: FakeContext;
  private sink: ScreencastOptions['onFrame'] | null = null;
  private readonly frame: FakeFrame = { url: () => this.address, parentFrame: () => null };

  constructor(owner: FakeContext) {
    super();
    this.owner = owner;
  }

  readonly screencast = {
    start: vi.fn(async (options: ScreencastOptions) => {
      this.sink = options.onFrame;
    }),
    stop: vi.fn(async () => {
      this.sink = null;
    }),
  };

  readonly goto = vi.fn(async (url: string, _options?: unknown) => {
    this.address = url;
  });
  readonly goBack = vi.fn(async (_options?: unknown) => null);
  readonly goForward = vi.fn(async (_options?: unknown) => null);
  readonly reload = vi.fn(async (_options?: unknown) => null);
  readonly bringToFront = vi.fn(async () => undefined);
  readonly setViewportSize = vi.fn(async (_size: unknown) => undefined);
  readonly title = vi.fn(async () => this.heading);
  readonly evaluate = vi.fn(async (run: (arg: string) => unknown, arg: string): Promise<unknown> => runInPage({ [GUARD_FLAG]: this.guard }, () => run(arg)));
  readonly close = vi.fn(async () => this.shut());

  url(): string {
    return this.address;
  }

  isClosed(): boolean {
    return this.closed;
  }

  mainFrame(): FakeFrame {
    return this.frame;
  }

  context(): FakeContext {
    return this.owner;
  }

  /** The browser paints. */
  paint(picture: string): void {
    this.sink?.({ data: Buffer.from(picture) });
  }

  /** The top frame lands on a new address. */
  navigate(address: string): void {
    this.address = address;
    this.emit('framenavigated', this.frame);
  }

  /** A frame inside the page lands on a new address. */
  navigateInner(address: string): void {
    this.emit('framenavigated', { url: () => address, parentFrame: () => this.frame });
  }

  shut(): void {
    this.closed = true;
    this.owner.forget(this);
    this.emit('close');
  }
}

export class FakeCdp {
  readonly send = vi.fn(async (_method: string, _params?: unknown) => undefined);
}

type Binding = (source: unknown, payload: unknown) => unknown;
type RouteHandler = (route: unknown, request: unknown) => Promise<void>;

export class FakeContext extends EventEmitter {
  readonly bindings = new Map<string, Binding>();
  readonly scripts: string[] = [];
  readonly cdps = new Map<FakePage, FakeCdp>();
  onRoute: RouteHandler | null = null;
  private readonly open: FakePage[] = [];

  readonly setDefaultNavigationTimeout = vi.fn((_ms: number) => undefined);
  readonly setOffline = vi.fn(async (_offline: boolean) => undefined);
  readonly addCookies = vi.fn(async (_cookies: unknown[]): Promise<void> => undefined);
  readonly exposeBinding = vi.fn(async (name: string, binding: Binding) => {
    this.bindings.set(name, binding);
  });
  /** Kept as source, as Playwright sends it: a script's text, or a function with its argument. */
  readonly addInitScript = vi.fn((script: { content: string } | ((arg: never) => void), arg?: unknown): Promise<void> => {
    this.scripts.push(typeof script === 'function' ? `(${script.toString()})(${JSON.stringify(arg)})` : script.content);
    return Promise.resolve();
  });
  readonly route = vi.fn(async (_pattern: string, handler: RouteHandler) => {
    this.onRoute = handler;
  });
  readonly newCDPSession = vi.fn(async (page: FakePage) => {
    const cdp = new FakeCdp();
    this.cdps.set(page, cdp);
    return cdp;
  });

  pages(): FakePage[] {
    return [...this.open];
  }

  async newPage(): Promise<FakePage> {
    return this.openTab();
  }

  /** A tab the application opened. */
  openTab(prepare: (page: FakePage) => void = () => undefined): FakePage {
    const page = new FakePage(this);
    prepare(page);
    this.open.push(page);
    this.emit('page', page);
    return page;
  }

  forget(page: FakePage): void {
    this.open.splice(this.open.indexOf(page), 1);
  }
}

/** A browser process. One context, as a session opens it. */
export class FakeBrowser extends EventEmitter {
  readonly context = new FakeContext();
  readonly newContext = vi.fn(async (_options: unknown) => this.context);
  readonly close = vi.fn(async () => undefined);

  get page(): FakePage {
    const page = this.context.pages()[0];
    if (!page) throw new Error('No page was opened');
    return page;
  }

  /** The process is gone. */
  crash(): void {
    this.emit('disconnected');
  }

  asBrowser(): Browser {
    return this as unknown as Browser;
  }
}
