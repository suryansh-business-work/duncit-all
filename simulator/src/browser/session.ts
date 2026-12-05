import type { Browser, BrowserContext, CDPSession, Page, Request, Route } from 'playwright-core';
import { WorkerError, firstLine } from '../errors.ts';
import { EgressProxy, type EgressDecision } from '../net/egressProxy.ts';
import { declinedConsent, declinedStoredConsent, storeDeclinedConsent } from './consent.ts';
import { FrameCapture } from './capture.ts';
import { EventLog, type EventActor, type EventData } from './events.ts';
import { GUARD_BINDING, GUARD_FLAG, guardSource } from './pageGuard.ts';
import { safeText, safeUrl } from './redact.ts';
import { blockedPage, hostOf } from './blockedPage.ts';
import { RequestPolicy, reachableHosts } from './requestPolicy.ts';
import { captureSize, type NetworkProfile, type SessionSpec } from './spec.ts';
import { contextOptions } from './launch.ts';

/**
 * One live browser: its process, its only way out (the egress proxy), its
 * privacy guard, its picture and its log. Everything the API server can do to a
 * browser goes through here; nothing else holds the page.
 */

export interface SessionDeps {
  launch: (spec: SessionSpec, proxyUrl: string) => Promise<Browser>;
  allowPrivateNetwork: boolean;
}

export interface SessionInfo {
  id: string;
  open: boolean;
  url: string;
  title: string;
  tabs: { index: number; url: string; active: boolean }[];
  width: number;
  height: number;
  capture_width: number;
  capture_height: number;
  guard_ok: boolean;
  started_at: string;
  last_activity_at: string;
  frames: number;
  viewers: number;
  last_event: number;
}

const MAX_TABS = 5;
const NAVIGATION_TIMEOUT_MS = 30_000;
const GUARD_RETRY_MS = 50;
const LOGGED_RESOURCES: ReadonlySet<string> = new Set(['document', 'xhr', 'fetch', 'websocket']);

const NETWORK: Record<NetworkProfile, { offline: boolean; latency: number; down: number; up: number }> = {
  // -1 is DevTools' own way of saying "not limited": it takes an earlier profile off.
  NONE: { offline: false, latency: 0, down: -1, up: -1 },
  FAST_4G: { offline: false, latency: 60, down: 1_200_000, up: 400_000 },
  SLOW_4G: { offline: false, latency: 150, down: 200_000, up: 90_000 },
  SLOW_3G: { offline: false, latency: 400, down: 50_000, up: 50_000 },
  OFFLINE: { offline: true, latency: 0, down: 0, up: 0 },
};

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** The top frame is moving. Playwright has no frame yet for a new tab's first request, which is always one. */
function isTopNavigation(request: Request): boolean {
  if (!request.isNavigationRequest()) return false;
  try {
    return request.frame().parentFrame() === null;
  } catch {
    return true;
  }
}

export class BrowserSession {
  readonly id: string;
  readonly spec: SessionSpec;
  readonly events = new EventLog();
  readonly capture = new FrameCapture();
  readonly startedAt = Date.now();
  lastActivityAt = Date.now();
  /** Who is driving: every event is filed under them until somebody else acts. */
  actor: EventActor = 'SYSTEM';
  private readonly policy: RequestPolicy;
  private readonly proxy: EgressProxy;
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private active: Page | null = null;
  private viewport: { width: number; height: number };
  private network: NetworkProfile;
  /** Pages that are listened to already: a tab can come back to the screen many times. */
  private readonly watched = new WeakSet<Page>();
  private guardOk = false;
  private guardCheck = 0;
  private readonly guardListeners = new Set<(ok: boolean) => void>();
  private cdpOf: { page: Page; cdp: CDPSession } | null = null;

  constructor(spec: SessionSpec, deps: Pick<SessionDeps, 'allowPrivateNetwork'>) {
    this.id = spec.id;
    this.spec = spec;
    this.viewport = { width: spec.device.width, height: spec.device.height };
    this.network = spec.network;
    this.policy = new RequestPolicy(spec.policy);
    this.proxy = new EgressProxy({
      hosts: reachableHosts(spec.policy),
      allowPrivateNetwork: deps.allowPrivateNetwork,
      onDecision: (decision) => this.onEgress(decision),
    });
  }

  static async open(spec: SessionSpec, deps: SessionDeps): Promise<BrowserSession> {
    const session = new BrowserSession(spec, deps);
    try {
      await session.start(deps);
      return session;
    } catch (error) {
      await session.close('FAILED');
      throw error instanceof WorkerError ? error : new WorkerError('LAUNCH_FAILED', `The browser could not start: ${safeText(firstLine(error))}`, 502);
    }
  }

  private async start(deps: SessionDeps): Promise<void> {
    if (!this.policy.allowsNavigation(this.spec.start_url)) throw new WorkerError('BLOCKED_NAVIGATION', 'The start address is not on an allowed host', 403);
    const browser = await deps.launch(this.spec, await this.proxy.start());
    this.browser = browser;
    browser.on('disconnected', () => {
      this.context = null;
      this.events.add('SESSION', 'BROWSER_CLOSED', 'SYSTEM');
    });
    const context = await browser.newContext(contextOptions(this.spec));
    this.context = context;
    context.setDefaultNavigationTimeout(NAVIGATION_TIMEOUT_MS);
    const decidedAt = new Date();
    await context.addCookies([declinedConsent(this.spec.start_url, decidedAt)]);
    await context.addInitScript(storeDeclinedConsent, declinedStoredConsent(this.spec.start_url, decidedAt));
    await context.exposeBinding(GUARD_BINDING, (_source, payload: unknown) => this.onReport(payload));
    await context.addInitScript({
      content: guardSource({ maskPersonalText: this.spec.privacy.mask_personal_text, selectors: this.spec.privacy.selectors, binding: GUARD_BINDING }),
    });
    // A request whose page is gone rejects here, and nothing else would catch it: the process would end.
    await context.route('**/*', (route, request) => this.onRequest(route, request).catch(() => undefined));
    await this.activate(await context.newPage());
    // After the first page, which would otherwise be announced as a tab the application opened.
    this.listen(context);
    this.events.add('SESSION', 'STARTED', 'SYSTEM', { browser: this.spec.browser, read_only: this.spec.policy.read_only });
    await this.goto(this.spec.start_url);
  }

  private listen(context: BrowserContext): void {
    context.on('page', (page) => {
      this.onPage(page).catch(() => undefined);
    });
    context.on('console', (message) => {
      this.events.add('CONSOLE', message.type().toUpperCase(), this.actor, { text: safeText(message.text()) });
    });
    context.on('weberror', (error) => {
      this.events.add('CONSOLE', 'PAGE_ERROR', this.actor, { text: safeText(firstLine(error.error())) });
    });
    context.on('response', (response) => {
      const request = response.request();
      if (!LOGGED_RESOURCES.has(request.resourceType())) return;
      this.events.add('NETWORK', 'RESPONSE', this.actor, { method: request.method(), url: safeUrl(request.url()), status: response.status() });
    });
    context.on('requestfailed', (request) => {
      if (!LOGGED_RESOURCES.has(request.resourceType())) return;
      this.events.add('NETWORK', 'FAILED', this.actor, { method: request.method(), url: safeUrl(request.url()), reason: String(request.failure()?.errorText) });
    });
  }

  /** The page everything acts on. */
  get page(): Page {
    if (!this.active || this.active.isClosed()) throw new WorkerError('SESSION_CLOSED', 'The browser of this session is closed', 410);
    return this.active;
  }

  get isOpen(): boolean {
    return this.context !== null && this.active !== null && !this.active.isClosed();
  }

  get guarded(): boolean {
    return this.guardOk;
  }

  get browserContext(): BrowserContext {
    if (!this.context) throw new WorkerError('SESSION_CLOSED', 'The browser of this session is closed', 410);
    return this.context;
  }

  onGuard(listener: (ok: boolean) => void): () => void {
    this.guardListeners.add(listener);
    return () => {
      this.guardListeners.delete(listener);
    };
  }

  touch(actor: EventActor): void {
    this.actor = actor;
    this.lastActivityAt = Date.now();
  }

  private async onPage(page: Page): Promise<void> {
    if (page === this.active) return;
    const pages = this.browserContext.pages();
    if (!this.spec.policy.follow_tabs || pages.length > MAX_TABS) {
      this.events.add('SECURITY', 'TAB_BLOCKED', this.actor);
      await page.close();
      return;
    }
    this.events.add('SESSION', 'TAB_OPENED', this.actor, { tabs: pages.length });
    await this.activate(page);
  }

  private watch(page: Page): void {
    if (this.watched.has(page)) return;
    this.watched.add(page);
    page.on('framenavigated', (frame) => {
      if (page !== this.active || frame !== page.mainFrame()) return;
      this.events.add('SESSION', 'NAVIGATED', this.actor, { url: safeUrl(frame.url()) });
      this.verifyGuard(page).catch(() => undefined);
    });
    page.on('dialog', (dialog) => {
      this.events.add('SESSION', 'DIALOG_DISMISSED', this.actor, { kind: dialog.type() });
      dialog.dismiss().catch(() => undefined);
    });
    page.on('close', () => {
      this.onClosed(page).catch(() => undefined);
    });
  }

  private async activate(page: Page): Promise<void> {
    this.active = page;
    this.watch(page);
    this.verifyGuard(page).catch(() => undefined);
    await this.applyNetwork(page, this.network);
    await this.capture.attach(page, captureSize({ ...this.viewport, scale: this.spec.device.scale }));
  }

  private async onClosed(page: Page): Promise<void> {
    if (page !== this.active) return;
    const next = this.context?.pages().at(-1);
    if (next) await this.activate(next);
  }

  /**
   * Asks the page whether the guard is running, and holds the picture until it
   * says yes. Only the newest navigation's answer counts.
   */
  private async verifyGuard(page: Page): Promise<void> {
    this.guardCheck += 1;
    const check = this.guardCheck;
    this.setGuard(false);
    for (let attempt = 0; attempt < 100 && check === this.guardCheck; attempt += 1) {
      const ok = await page.evaluate((flag) => Reflect.get(globalThis, flag) === true, GUARD_FLAG).catch(() => false);
      if (check !== this.guardCheck || page.isClosed()) return;
      if (ok) {
        this.setGuard(true);
        return;
      }
      await wait(GUARD_RETRY_MS);
    }
  }

  private setGuard(ok: boolean): void {
    this.guardOk = ok;
    this.capture.hold(!ok);
    for (const listener of this.guardListeners) listener(ok);
  }

  private async onRequest(route: Route, request: Request): Promise<void> {
    const navigation = isTopNavigation(request);
    const verdict = this.policy.judge({ url: request.url(), method: request.method(), navigation, body: request.postData() });
    if (verdict === 'ALLOW') {
      await route.continue();
      return;
    }
    this.events.add('SECURITY', verdict, this.actor, { method: request.method(), url: safeUrl(request.url()) });
    // A page that says why, not Chrome's own error page: the session, its tab and its recording carry on.
    if (navigation && request.method() === 'GET') await route.fulfill(blockedPage(verdict, request.url()));
    else await route.abort('blockedbyclient');
  }

  private onEgress(decision: EgressDecision): void {
    if (decision.allowed) return;
    this.events.add('SECURITY', 'EGRESS_BLOCKED', this.actor, { host: decision.host, port: decision.port, reason: decision.reason });
  }

  /** A page can call the binding too, so what arrives is data: bounded, typed, never trusted. */
  private onReport(payload: unknown): void {
    if (typeof payload !== 'string' || payload.length > 2_000) return;
    let raw: Record<string, unknown> | null;
    try {
      raw = JSON.parse(payload) as Record<string, unknown> | null;
    } catch {
      return;
    }
    const type = String(raw?.type);
    if (!raw || !['CLICK', 'CHANGE', 'SUBMIT'].includes(type)) return;
    const data: EventData = { sensitive: raw.sensitive === true };
    for (const key of ['role', 'name', 'test_id', 'placeholder']) {
      const value = raw[key];
      if (typeof value === 'string' && value) data[key] = safeText(value, 80);
    }
    for (const key of ['x', 'y']) {
      const value = Number(raw[key]);
      if (value >= 0 && value <= 1) data[key] = Math.round(value * 1000) / 1000;
    }
    this.events.add('INTERACTION', type, this.actor, data);
  }

  async goto(url: string, timeout: number = NAVIGATION_TIMEOUT_MS): Promise<void> {
    const page = this.page;
    const target = URL.canParse(url) ? url : new URL(url, page.url()).toString();
    if (!this.policy.allowsNavigation(target)) {
      this.events.add('SECURITY', 'BLOCKED_NAVIGATION', this.actor, { url: safeUrl(target) });
      throw new WorkerError('BLOCKED_NAVIGATION', `${hostOf(target)} is not one of the hosts this application may open. Add it to the application in the Tech portal if it belongs to it.`, 403);
    }
    await page.goto(target, { waitUntil: 'domcontentloaded', timeout });
  }

  async back(): Promise<void> {
    await this.page.goBack({ waitUntil: 'domcontentloaded' });
  }

  async forward(): Promise<void> {
    await this.page.goForward({ waitUntil: 'domcontentloaded' });
  }

  async reload(): Promise<void> {
    await this.page.reload({ waitUntil: 'domcontentloaded' });
  }

  async switchTab(index: number): Promise<void> {
    const page = this.browserContext.pages()[index];
    if (!page) throw new WorkerError('NO_SUCH_TAB', 'There is no such tab', 404);
    if (page !== this.active) await this.activate(page);
    await page.bringToFront();
  }

  async rotate(): Promise<{ width: number; height: number }> {
    const { width, height } = this.viewport;
    this.viewport = { width: height, height: width };
    await this.page.setViewportSize(this.viewport);
    await this.capture.attach(this.page, captureSize({ ...this.viewport, scale: this.spec.device.scale }));
    this.events.add('INTERACTION', 'ROTATE', this.actor, this.viewport);
    return this.viewport;
  }

  /** The DevTools connection of the page on screen; null for the engines that have none. */
  async cdp(): Promise<CDPSession | null> {
    if (this.spec.browser !== 'chromium') return null;
    const page = this.page;
    if (this.cdpOf?.page !== page) this.cdpOf = { page, cdp: await this.browserContext.newCDPSession(page) };
    return this.cdpOf.cdp;
  }

  async applyNetwork(page: Page, profile: NetworkProfile): Promise<void> {
    this.network = profile;
    await page.context().setOffline(profile === 'OFFLINE');
    const cdp = await this.cdp();
    if (!cdp) return;
    const { offline, latency, down, up } = NETWORK[profile];
    await cdp.send('Network.emulateNetworkConditions', { offline, latency, downloadThroughput: down, uploadThroughput: up });
  }

  async info(): Promise<SessionInfo> {
    const open = this.isOpen;
    const size = captureSize({ ...this.viewport, scale: this.spec.device.scale });
    const pages = this.context?.pages() ?? [];
    return {
      id: this.id,
      open,
      url: open ? safeUrl(this.page.url()) : '',
      title: open ? safeText(await this.page.title().catch(() => ''), 120) : '',
      tabs: pages.map((page, index) => ({ index, url: safeUrl(page.url()), active: page === this.active })),
      width: this.viewport.width,
      height: this.viewport.height,
      capture_width: size.width,
      capture_height: size.height,
      guard_ok: this.guardOk,
      started_at: new Date(this.startedAt).toISOString(),
      last_activity_at: new Date(this.lastActivityAt).toISOString(),
      frames: this.capture.frames,
      viewers: this.capture.viewers,
      last_event: this.events.last,
    };
  }

  async close(reason: string): Promise<void> {
    this.events.add('SESSION', 'CLOSED', 'SYSTEM', { reason });
    await this.capture.detach();
    const { browser } = this;
    this.browser = null;
    this.context = null;
    this.active = null;
    await browser?.close().catch(() => undefined);
    await this.proxy.close().catch(() => undefined);
  }
}
