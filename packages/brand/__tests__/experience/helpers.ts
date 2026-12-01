import { CONSENT_COOKIE, makeConsent, writeWebConsent } from '@duncit/utils';
import { vi } from 'vitest';
import { experienceCopy } from '../../src/experience/copy';
import type { ExperienceSettings } from '../../src/experience/api';
import { Bag } from '../../src/experience/bag';
import type { Stage } from '../../src/experience/stage';
import type { WxConfig, WxItem, WxValues } from '../../src/experience/types';

/** Every word as its own key, so a test can tell which one a component wrote. */
export const copy = experienceCopy((key) => key);
export const word = (name: string) => `website.brand.experience.${name}`;

export const settings: ExperienceSettings = {
  site: 'MAIN',
  app: 'main-website',
  graphqlUrl: 'https://api.test/graphql',
  serverUrl: 'https://api.test',
  copy,
};

export const NOW = Date.parse('2026-12-01T10:00:00.000Z');
export const iso = (fromNow: number) => new Date(NOW + fromNow).toISOString();

export const HOUR = 3_600_000;
export const image = (name: string) => `https://ik.imagekit.io/duncit/${name}.png`;

let made = 0;

/** A component as the server sends it: a campaign's inline banner unless a test says otherwise. */
export function item(over: Partial<WxItem> = {}): WxItem {
  made += 1;
  return {
    kind: 'CAMPAIGN',
    entity_id: 'campaign-1',
    component_id: `component-${made}`,
    type: 'INLINE_BANNER',
    placement: 'INLINE_PRIMARY',
    layer: 'FLOW',
    group: null,
    intrusive: false,
    priority: 50,
    values: { heading: 'Diwali offer' },
    variants: [],
    devices: ['DESKTOP', 'TABLET', 'MOBILE'],
    trigger: 'IMMEDIATE',
    delay_seconds: 0,
    scroll_percent: 0,
    frequency: 'EVERY_VISIT',
    frequency_hours: 0,
    max_views: 0,
    dismissible: true,
    dismiss_hours: 24,
    suppress_after_conversion: false,
    goal: 'CTA_CLICK',
    starts_at: iso(-HOUR),
    ends_at: null,
    ...over,
  };
}

export function config(items: WxItem[], over: Partial<WxConfig> = {}): WxConfig {
  return {
    v: 1,
    site: 'MAIN',
    path: '/',
    server_time: iso(0),
    next_change_at: null,
    safeguards: { cooldown_seconds: 30, max_intrusive: 2 },
    items,
    ...over,
  };
}

/** What a component is given, with everything it can say recorded. */
export function stage(values: WxValues, over: Partial<WxItem> = {}) {
  const bag = new Bag();
  const spoken = {
    press: vi.fn<(href: string) => void>(),
    interact: vi.fn<() => void>(),
    close: vi.fn<() => void>(),
    end: vi.fn<() => void>(),
    convert: vi.fn<() => void>(),
    fail: vi.fn<(error: unknown) => void>(),
  };
  const of = item({ ...over, values });
  const made: Stage = {
    item: of,
    values,
    variant: null,
    settings,
    path: '/',
    preview: false,
    bag,
    now: Date.now,
    device: () => 'DESKTOP',
    id: (name) => `${of.component_id}-${name}`,
    endings: new Set(),
    ...spoken,
  };
  return { stage: made, bag, ...spoken };
}

/** What the window of a visitor looks like. */
export interface Visitor {
  width: number;
  finePointer: boolean;
  reducedMotion: boolean;
  painted: boolean;
}

export const visitor: Visitor = { width: 1280, finePointer: true, reducedMotion: false, painted: false };

const queries: { query: string; listeners: Set<() => void> }[] = [];

const matches = (query: string): boolean => {
  if (query.includes('reduced-motion')) return visitor.reducedMotion;
  if (query.includes('pointer')) return visitor.finePointer;
  return visitor.width >= Number.parseInt(query.slice(query.indexOf(':') + 1), 10);
};

/** Changes the window, and tells whoever was watching it. */
export function change(over: Partial<Visitor>): void {
  Object.assign(visitor, over);
  for (const { listeners } of queries) for (const listener of [...listeners]) listener();
}

export const mediaListeners = () => queries.reduce((sum, { listeners }) => sum + listeners.size, 0);

export interface SeenObserver {
  callback: IntersectionObserverCallback;
  target: Element | null;
  connected: boolean;
}

export const seenObservers: SeenObserver[] = [];

/** Tells the observers of an element (or of all) that it is on screen, or has left it. */
export function onScreen(target: Element | null, isIntersecting = true, intersectionRatio = 1, height = 0): void {
  for (const observer of seenObservers.filter((one) => one.connected && (target === null || one.target === target))) {
    const entry = { isIntersecting, intersectionRatio, intersectionRect: { height }, target: observer.target };
    observer.callback([entry as unknown as IntersectionObserverEntry], {} as IntersectionObserver);
  }
}

class FakeIntersectionObserver {
  private readonly held: SeenObserver;
  constructor(callback: IntersectionObserverCallback) {
    this.held = { callback, target: null, connected: true };
    seenObservers.push(this.held);
  }
  observe(target: Element) {
    this.held.target = target;
  }
  disconnect() {
    this.held.connected = false;
  }
}

export const resizeObservers: { callback: () => void; targets: Element[] }[] = [];

class FakeResizeObserver {
  private readonly held: { callback: () => void; targets: Element[] };
  constructor(callback: () => void) {
    this.held = { callback, targets: [] };
    resizeObservers.push(this.held);
  }
  observe(target: Element) {
    this.held.targets.push(target);
  }
  disconnect() {
    this.held.targets.length = 0;
  }
}

/** Places an element in the window; jsdom lays nothing out. */
export function box(element: Element, rect: Partial<DOMRect>): void {
  const full = { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0, x: 0, y: 0, ...rect };
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({ ...full, toJSON: () => full });
}

/** A browser that jsdom does not have all of, on a page with every slot the sites have. */
export function openBrowser(): void {
  Object.assign(visitor, { width: 1280, finePointer: true, reducedMotion: false, painted: false });
  queries.length = 0;
  seenObservers.length = 0;
  resizeObservers.length = 0;
  vi.useFakeTimers({ now: NOW, toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame'] });
  vi.stubGlobal('matchMedia', (query: string) => {
    const held = { query, listeners: new Set<() => void>() };
    queries.push(held);
    return {
      get matches() {
        return matches(query);
      },
      addEventListener: (_type: string, listener: () => void) => held.listeners.add(listener),
      removeEventListener: (_type: string, listener: () => void) => held.listeners.delete(listener),
    };
  });
  vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  vi.spyOn(globalThis.performance, 'getEntriesByType').mockImplementation(() => (visitor.painted ? ([{}] as unknown as PerformanceEntryList) : []));
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close() {
    this.open = false;
  };
  HTMLElement.prototype.scrollIntoView = vi.fn();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockReturnValue(undefined);
  vi.spyOn(console, 'warn').mockReturnValue(undefined);
  delete (globalThis as { duncitFirstFrame?: boolean }).duncitFirstFrame;
  localStorage.clear();
  sessionStorage.clear();
  document.cookie = `${CONSENT_COOKIE}=; path=/; max-age=0`;
  document.head.innerHTML = '';
  document.documentElement.removeAttribute('style');
  document.body.innerHTML = `
    <div data-wx-slot="TOP_BAR"></div>
    <div data-wx-slot="HEADER"></div>
    <header><nav data-wx-anchor="HEADER"><a href="/" class="duncit-mark" data-brand-logo="header"><img src="https://ik.imagekit.io/duncit/logo.png" alt="Duncit" style="height:40px; width:auto" /></a></nav></header>
    <main>
      <div data-wx-slot="HERO"><div data-wx-original><section data-wx-anchor="HERO"><h1>Make friends</h1></section></div></div>
      <div data-wx-slot="INLINE_PRIMARY"></div>
      <section id="between">Pods</section>
      <div data-wx-slot="INLINE_SECONDARY"></div>
    </main>
    <div data-wx-slot="FOOTER"></div>
    <footer><span class="duncit-mark" data-brand-logo="footer"><span class="duncit-wordmark" data-name="Duncit">duncit</span></span></footer>`;
}

export function closeBrowser(): void {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
  document.head.innerHTML = '';
}

export const allowAnalytics = () => writeWebConsent(makeConsent({ analytics: true, marketing: false }));
export const refuseAnalytics = () => writeWebConsent(makeConsent({ analytics: false, marketing: false }));

/** Lets promises settle while the clock stands still. */
export async function settle(turns = 20): Promise<void> {
  if (turns === 0) return;
  await Promise.resolve();
  await settle(turns - 1);
}

export const $ = <E extends HTMLElement = HTMLElement>(selector: string): E => {
  const found = document.querySelector<E>(selector);
  if (!found) throw new Error(`nothing matches ${selector}`);
  return found;
};

export const $$ = (selector: string): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(selector)];

/** Everything on the page a visitor could notice, to prove that nothing was left behind. */
export const pageNow = () => ({
  body: document.body.innerHTML,
  head: document.head.innerHTML,
  root: document.documentElement.getAttribute('style'),
  theme: document.documentElement.dataset.theme,
});
