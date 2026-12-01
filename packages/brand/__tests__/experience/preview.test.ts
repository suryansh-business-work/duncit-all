// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startPreview } from '../../src/experience/preview';
import type { Disposer, WxItem, WxPreviewConfig } from '../../src/experience/types';
import { $, $$, HOUR, allowAnalytics, closeBrowser, config, iso, item, openBrowser, pageNow, settings, settle, word } from './helpers';

const PORTAL = 'https://marketing.duncit.com';
const CONSOLE = { source: 'duncit-wx-portal' };

let stop: Disposer;
let posted: { message: Record<string, unknown>; target: string }[];
/** The window of the console that framed the page. */
let parent: { postMessage: (message: Record<string, unknown>, target: string) => void };
let fetchMock: ReturnType<typeof vi.fn>;

const bar = (over: Partial<WxItem> = {}) => item({ type: 'ANNOUNCEMENT_BAR', placement: 'TOP_BAR', group: 'TOP_BAR', ...over });
const popup = (over: Partial<WxItem> = {}) => item({ type: 'PROMO_POPUP', placement: 'POPUP', layer: 'BLOCKING', group: 'BLOCKING', intrusive: true, values: { heading: 'Stay' }, ...over });

const preview = (items: WxItem[]): WxPreviewConfig => ({ ...config(items), preview: true, portal_origin: PORTAL, expires_at: iso(HOUR) });

const open = (items: WxItem[]) => {
  stop = startPreview(settings, preview(items));
};

/** A message event with a sender jsdom lets a test choose. */
function messageFrom(data: unknown, { origin = PORTAL, source = parent }: { origin?: string; source?: unknown }): MessageEvent {
  const event = new MessageEvent('message', { data, origin });
  Object.defineProperty(event, 'source', { value: source });
  return event;
}

const ask = (message: Record<string, unknown>) => globalThis.dispatchEvent(messageFrom({ ...CONSOLE, ...message }, {}));
const told = (type: string) => posted.filter(({ message }) => message.type === type).map(({ message }) => message);
const lastState = () => told('state').at(-1) as { rendered: { component_id: string }[]; hidden: { component_id: string; reason: string }[]; errors: unknown[] };
const drawn = () => lastState().rendered.map(({ component_id }) => component_id);

beforeEach(() => {
  openBrowser();
  posted = [];
  parent = { postMessage: (message, target) => posted.push({ message, target }) };
  vi.stubGlobal('parent', parent);
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  stop?.();
  delete document.documentElement.dataset.theme;
  closeBrowser();
});

describe('a preview', () => {
  it('says what it is, tells the console it is ready and what it drew, and only the console’s own address hears it', async () => {
    const one = bar();
    open([one]);
    await settle();
    expect($('.wx-ribbon').textContent).toBe(word('preview.label'));
    expect(told('ready')).toEqual([{ source: 'duncit-wx-site', type: 'ready', site: 'MAIN', path: '/', slots: expect.arrayContaining(['TOP_BAR', 'HERO', 'POPUP']) }]);
    expect(told('state')).toEqual([{ source: 'duncit-wx-site', type: 'state', rendered: [{ component_id: one.component_id, type: 'ANNOUNCEMENT_BAR', placement: 'TOP_BAR' }], hidden: [], errors: [] }]);
    expect(new Set(posted.map(({ target }) => target))).toEqual(new Set([PORTAL]));
  });

  it('says nothing to anybody when it was opened in a tab of its own', async () => {
    vi.stubGlobal('parent', globalThis.window);
    open([bar()]);
    await settle();
    expect(posted).toEqual([]);
    expect($$('.wx-bar')).toHaveLength(1);
  });

  it('counts nothing, sends nothing and remembers nothing, even for somebody who allowed analytics', async () => {
    allowAnalytics();
    const [closes, views] = [bar(), popup({ frequency: 'ONCE_PER_SESSION' })];
    open([closes, views]);
    $('.wx-bar .wx-close').click();
    vi.advanceTimersByTime(10_000);
    await settle();
    expect(fetchMock).not.toHaveBeenCalled();
    expect([localStorage.length, sessionStorage.length]).toEqual([0, 0]);
  });

  it('ignores what this browser has closed or seen before', () => {
    const one = bar();
    localStorage.setItem(`wx:dismissed:${one.component_id}`, String(Date.now() + HOUR));
    open([one]);
    expect($$('.wx-bar')).toHaveLength(1);
  });

  it('leaves the page exactly as it was when it stops', () => {
    const before = pageNow();
    open([bar(), popup()]);
    stop();
    expect(pageNow()).toEqual(before);
    ask({ type: 'mode', mode: 'ENABLED' });
    expect($$('.wx-bar')).toHaveLength(0);
  });
});

describe('what the console may ask', () => {
  it('draws unsaved work from scratch', async () => {
    const first = bar();
    open([first]);
    const next = bar({ values: { heading: 'Unsaved' } });
    ask({ type: 'config', config: config([next]) });
    await settle();
    expect($('.wx-bar .wx-heading').textContent).toBe('Unsaved');
    expect($$('.wx-bar')).toHaveLength(1);
    expect(drawn()).toEqual([next.component_id]);
  });

  it('shows the page as it was built, and the draft again', async () => {
    const one = bar();
    open([one]);
    ask({ type: 'mode', mode: 'ORIGINAL' });
    expect($$('.wx-bar')).toHaveLength(0);
    expect(lastState()).toMatchObject({ rendered: [], hidden: [], errors: [] });
    ask({ type: 'simulate', event: 'DISMISS' });
    ask({ type: 'simulate', event: 'COUNTDOWN_END' });
    ask({ type: 'simulate', event: 'TRIGGER' });
    ask({ type: 'simulate', event: 'SCROLL' });
    ask({ type: 'highlight', component_id: one.component_id });
    ask({ type: 'mode', mode: 'ENABLED' });
    await settle();
    expect(drawn()).toEqual([one.component_id]);
  });

  it('switches the theme without remembering it', () => {
    open([]);
    ask({ type: 'theme', theme: 'dark' });
    expect(document.documentElement.dataset.theme).toBe('dark');
    ask({ type: 'theme', theme: 'anything else' });
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(localStorage).toHaveLength(0);
  });

  it('pulls triggers, closes, runs countdowns out and starts over', async () => {
    const scrolls = popup({ trigger: 'SCROLL', scroll_percent: 80 });
    const counts = item({ type: 'COUNTDOWN_BANNER', values: { heading: 'Ends', countdown_to: iso(HOUR) } });
    const exits = item({ type: 'EXIT_INTENT_POPUP', placement: 'POPUP', layer: 'BLOCKING', group: null, trigger: 'EXIT_INTENT', values: { heading: 'Wait' } });
    Object.defineProperty(document.documentElement, 'scrollHeight', { value: 9000, configurable: true });
    open([scrolls, counts, exits]);
    await settle();
    expect(lastState().hidden).toEqual([
      { component_id: scrolls.component_id, reason: 'WAITING_TRIGGER' },
      { component_id: exits.component_id, reason: 'WAITING_TRIGGER' },
    ]);

    ask({ type: 'simulate', event: 'SCROLL' });
    ask({ type: 'simulate', event: 'EXIT_INTENT' });
    expect($$('dialog').map((dialog) => dialog.dataset.wxId)).toEqual([scrolls.component_id, exits.component_id]);

    ask({ type: 'simulate', event: 'DISMISS', component_id: exits.component_id });
    ask({ type: 'simulate', event: 'COUNTDOWN_END', component_id: counts.component_id });
    await settle();
    expect(drawn()).toEqual([scrolls.component_id]);

    ask({ type: 'simulate', event: 'RESET' });
    await settle();
    expect(drawn()).toEqual([counts.component_id]);
    ask({ type: 'simulate', event: 'TRIGGER', component_id: scrolls.component_id });
    expect($$('dialog')).toHaveLength(1);
    Object.defineProperty(document.documentElement, 'scrollHeight', { value: 0, configurable: true });
  });

  it('points at one component at a time', () => {
    const [a, b] = [bar(), item()];
    open([a, b]);
    ask({ type: 'highlight', component_id: a.component_id });
    expect($('.wx-bar').dataset.wxHighlight).toBe('');
    expect(HTMLElement.prototype.scrollIntoView).toHaveBeenCalledTimes(1);
    ask({ type: 'highlight', component_id: b.component_id });
    expect($$('[data-wx-highlight]').map((node) => node.dataset.wxId)).toEqual([b.component_id]);
    ask({ type: 'highlight', component_id: 'nobody' });
    expect($$('[data-wx-highlight]')).toHaveLength(0);
  });

  it('ignores what it does not know', () => {
    open([bar()]);
    ask({ type: 'run', code: 'alert(1)' });
    ask({ type: 'simulate', event: 'NOTHING' });
    expect($$('.wx-bar')).toHaveLength(1);
  });
});

describe('who it listens to', () => {
  it.each([
    ['another origin', { origin: 'https://evil.example' }],
    ['another Duncit console', { origin: 'https://crm.duncit.com' }],
    ['a window that did not frame it', { source: {} }],
    ['nobody', { source: null }],
  ])('not to %s', (_who, from) => {
    open([bar()]);
    globalThis.dispatchEvent(messageFrom({ ...CONSOLE, type: 'mode', mode: 'ORIGINAL' }, from));
    expect($$('.wx-bar')).toHaveLength(1);
  });

  it.each([null, 'a string', 7, {}, { source: 'duncit-wx-site', type: 'mode', mode: 'ORIGINAL' }, { source: 'duncit-wx-portal' }])('not to a message that is not the console’s: %j', (data) => {
    open([bar()]);
    globalThis.dispatchEvent(messageFrom(data, {}));
    expect($$('.wx-bar')).toHaveLength(1);
  });
});

describe('a landing page in a preview', () => {
  it('is shown when its draft is drawn, and not when it is taken off', async () => {
    document.body.innerHTML += `<div data-wx-landing-state="loading"></div><div data-wx-landing-state="missing" hidden></div><div data-wx-slot="PAGE"></div>`;
    open([item({ type: 'LANDING_PAGE', placement: 'PAGE', layer: 'PAGE' })]);
    await settle();
    expect($$('[data-wx-landing-state]').map((part) => part.hidden)).toEqual([true, true]);
    ask({ type: 'mode', mode: 'ORIGINAL' });
    expect($$('[data-wx-landing-state]').map((part) => part.hidden)).toEqual([true, false]);
  });
});
