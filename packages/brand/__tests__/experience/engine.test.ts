// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ExperienceEngine, pageSlots } from '../../src/experience/engine';
import type { EngineState } from '../../src/experience/live';
import { memoryStore, type WxStore } from '../../src/experience/store';
import type { WxItem } from '../../src/experience/types';
import { $, $$, HOUR, NOW, allowAnalytics, box, change, closeBrowser, config, image, iso, item, mediaListeners, onScreen, openBrowser, pageNow, refuseAnalytics, resizeObservers, seenObservers, settings, settle } from './helpers';

let engine: ExperienceEngine;
let store: WxStore;
let states: EngineState[];
const track = vi.fn<(type: string, item: WxItem, variant: string | null, message?: string) => void>();

function start(items: WxItem[], over: { preview?: boolean; safeguards?: { cooldown_seconds: number; max_intrusive: number }; server_time?: string } = {}) {
  engine = new ExperienceEngine({
    settings,
    path: '/',
    store,
    tracker: { track, flush: () => undefined, dispose: () => undefined },
    preview: over.preview ?? false,
    onState: (state) => states.push(state),
  });
  engine.apply(config(items, { ...(over.safeguards ? { safeguards: over.safeguards } : {}), ...(over.server_time ? { server_time: over.server_time } : {}) }));
  return engine;
}

const tracked = (type: string) => track.mock.calls.filter((call) => call[0] === type).map((call) => call[1].component_id);
const state = () => states.at(-1) as EngineState;
const drawnIds = () => $$('[data-wx-id]').map((node) => node.dataset.wxId);
const reason = (one: WxItem) => state().hidden.find((hidden) => hidden.component_id === one.component_id)?.reason;

const bar = (over: Partial<WxItem> = {}) => item({ type: 'ANNOUNCEMENT_BAR', placement: 'TOP_BAR', group: 'TOP_BAR', ...over });
const popup = (over: Partial<WxItem> = {}) => item({ type: 'PROMO_POPUP', placement: 'POPUP', layer: 'BLOCKING', group: 'BLOCKING', intrusive: true, values: { heading: 'Stay', cta_label: 'Go', cta_url: '#plans' }, ...over });
const floating = (over: Partial<WxItem> = {}) =>
  item({ type: 'FLOATING_CTA', placement: 'FLOATING', layer: 'FLOATING', group: 'FLOATING_BOTTOM_RIGHT', values: { cta_label: 'Get the app', cta_url: '/app' }, ...over });
const accent = (over: Partial<WxItem> = {}) =>
  item({ kind: 'OCCASION', entity_id: 'occasion-1', type: 'ACCENT_COLORS', placement: 'OVERLAY', layer: 'THEME', group: 'ACCENT', goal: null, values: { light_primary: '#FF9933', dark_primary: '#FFD166' }, ...over });

const consentBanner = (hidden = false) => {
  const banner = document.createElement('section');
  banner.className = 'duncit-consent';
  banner.hidden = hidden;
  document.body.append(banner);
  return banner;
};

beforeEach(() => {
  openBrowser();
  store = memoryStore();
  states = [];
  track.mockClear();
});
afterEach(() => {
  engine.dispose();
  closeBrowser();
});

describe('what a visitor sees', () => {
  it('draws the winner of each place, marks it, and leaves the page as it was when it stops', () => {
    const before = pageNow();
    const [first, second, beside] = [bar(), bar({ kind: 'OCCASION' }), item()];
    start([first, second, beside]);
    expect(drawnIds()).toEqual([first.component_id, beside.component_id]);
    expect($('[data-wx-id]').dataset.wxType).toBe('ANNOUNCEMENT_BAR');
    expect($$('#wx-style')).toHaveLength(1);
    engine.dispose();
    expect(pageNow()).toEqual(before);
    expect(vi.getTimerCount()).toBe(0);
    expect(mediaListeners()).toBe(0);
    expect(seenObservers.every((observer) => !observer.connected)).toBe(true);
    expect(resizeObservers.every((observer) => observer.targets.length === 0)).toBe(true);
  });

  it('draws every placement and both systems together without leaving anything behind', async () => {
    const before = pageNow();
    start([
      bar({ values: { heading: 'Offer', sticky: true } }),
      item({ type: 'HERO_BANNER', placement: 'HERO', group: 'HERO', values: { heading: 'Dance' } }),
      popup(),
      floating(),
      item({ type: 'STICKY_BOTTOM_BAR', placement: 'STICKY_BOTTOM', layer: 'FLOATING', group: 'STICKY_BOTTOM', values: { heading: 'Book', cta_label: 'Book', cta_url: '/b', countdown_to: iso(HOUR) } }),
      accent(),
      item({ kind: 'OCCASION', type: 'LOGO_VARIANT', placement: 'HEADER', layer: 'THEME', group: 'LOGO', values: { logo_light: image('logo') } }),
      item({ kind: 'OCCASION', type: 'HERO_ARTWORK', placement: 'HERO', layer: 'DECORATION', group: 'HERO_ARTWORK', values: { image_desktop: image('art') } }),
      item({ kind: 'OCCASION', type: 'FLOATING_ELEMENTS', placement: 'OVERLAY', layer: 'DECORATION', group: 'FLOATING_ELEMENTS', values: { shapes: ['STAR'] } }),
    ]);
    await vi.dynamicImportSettled();
    await settle();
    expect(state().rendered).toHaveLength(9);
    expect(state().errors).toEqual([]);
    engine.dispose();
    expect(pageNow()).toEqual(before);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('says what is drawn and what is hidden and why', async () => {
    const [first, second, waits, tablets, nowhere] = [bar(), bar(), floating({ trigger: 'DELAY', delay_seconds: 9 }), item({ devices: ['TABLET'] }), item({ placement: 'PAGE' })];
    start([first, second, waits, tablets, nowhere]);
    await settle();
    expect(state().rendered).toEqual([{ component_id: first.component_id, type: 'ANNOUNCEMENT_BAR', placement: 'TOP_BAR' }]);
    expect([second, tablets, nowhere, waits].map(reason)).toEqual(['GROUP', 'DEVICE', 'NO_SLOT', 'WAITING_TRIGGER']);
    expect(states).toHaveLength(1);
  });

  it('knows the slots of the page and the places it makes itself', () => {
    start([]);
    expect(pageSlots()).toEqual(['TOP_BAR', 'HEADER', 'HERO', 'INLINE_PRIMARY', 'INLINE_SECONDARY', 'FOOTER', 'FLOATING', 'POPUP', 'OVERLAY', 'STICKY_BOTTOM']);
  });

  it('keeps what is unchanged when a new configuration arrives, and swaps what is not', () => {
    const [kept, changed, gone] = [item({ placement: 'INLINE_PRIMARY' }), item({ placement: 'INLINE_SECONDARY' }), bar()];
    start([kept, changed, gone]);
    const node = engine.elementOf(kept.component_id);
    const arrived = floating();
    engine.apply(config([kept, { ...changed, values: { heading: 'New words' } }, arrived]));
    expect(engine.elementOf(kept.component_id)).toBe(node);
    expect($('[data-wx-slot="INLINE_SECONDARY"] h2').textContent).toBe('New words');
    expect($$('.wx-bar')).toHaveLength(0);
    expect(engine.elementOf(arrived.component_id)).not.toBeNull();
    expect(engine.elementOf('nobody')).toBeNull();
  });

  it('follows the window across a device width', () => {
    const [phones, desks] = [item({ devices: ['MOBILE'], placement: 'INLINE_PRIMARY' }), item({ devices: ['DESKTOP', 'TABLET'], placement: 'INLINE_SECONDARY' })];
    start([phones, desks]);
    expect(drawnIds()).toEqual([desks.component_id]);
    change({ width: 800 });
    expect(drawnIds()).toEqual([desks.component_id]);
    change({ width: 400 });
    expect(drawnIds()).toEqual([phones.component_id]);
  });

  it('waits for its first configuration, whatever the window does meanwhile', async () => {
    engine = new ExperienceEngine({ settings, path: '/', store, tracker: { track, flush: () => undefined, dispose: () => undefined }, preview: false, onState: (one) => states.push(one) });
    change({ width: 400 });
    await settle();
    expect(drawnIds()).toEqual([]);
    expect(states).toEqual([]);
  });

  it('draws again what moves when the visitor asks for less motion', () => {
    const one = item({ type: 'VIDEO_BANNER', values: { heading: 'See', video_url: 'https://ik.imagekit.io/a.mp4', video_loop: true } });
    start([one]);
    expect($<HTMLVideoElement>('video').loop).toBe(true);
    change({ reducedMotion: true });
    expect($<HTMLVideoElement>('video').loop).toBe(false);
  });
});

describe('time', () => {
  it('takes a component off at its end, lets the next one in, and puts the opening banner back', async () => {
    const [first, next] = [bar({ ends_at: iso(5000) }), bar()];
    const hero = item({ type: 'HERO_BANNER', placement: 'HERO', group: 'HERO', values: { heading: 'Dance' }, ends_at: iso(5000) });
    start([first, next, hero]);
    expect($('[data-wx-original]').hidden).toBe(true);
    vi.advanceTimersByTime(5011);
    await settle();
    expect(drawnIds()).toEqual([next.component_id]);
    expect($('[data-wx-original]').hidden).toBe(false);
    expect(reason(first)).toBe('ENDED');
  });

  it('counts by the server’s clock when the visitor’s is wrong', () => {
    start([bar({ ends_at: iso(2 * HOUR + 5000) })], { server_time: iso(2 * HOUR) });
    expect($$('.wx-bar')).toHaveLength(1);
    vi.advanceTimersByTime(5011);
    expect($$('.wx-bar')).toHaveLength(0);
  });

  it('takes a component off when its countdown runs out, and puts the next in its place', async () => {
    const [counting, next] = [bar({ type: 'COUNTDOWN_BANNER', values: { heading: 'Ends', countdown_to: iso(2000) } }), bar()];
    start([counting, next]);
    vi.advanceTimersByTime(2001);
    await settle();
    expect(drawnIds()).toEqual([next.component_id]);
    expect(reason(counting)).toBe('ENDED');
  });

  it('never shows one whose countdown had run out already', async () => {
    start([bar({ type: 'COUNTDOWN_BANNER', values: { heading: 'Ends', countdown_to: iso(-1) } })]);
    await settle();
    expect(drawnIds()).toEqual([]);
  });
});

describe('closing', () => {
  it('remembers it, counts it, and lets nothing take the place in this page view', async () => {
    const [first, next] = [bar(), bar()];
    start([first, next]);
    $('.wx-close').click();
    await settle();
    expect(drawnIds()).toEqual([]);
    expect(tracked('DISMISS')).toEqual([first.component_id]);
    expect(tracked('CLICK')).toEqual([]);
    expect([first, next].map(reason)).toEqual(['DISMISSED', 'DISMISSED']);
    expect(Number(store.local.get(`dismissed:${first.component_id}`))).toBe(NOW + 24 * HOUR);
  });

  it('stays away on the next page view for as long as it was closed for', () => {
    const one = bar({ dismiss_hours: 1 });
    start([one]);
    $('.wx-close').click();
    engine.dispose();
    start([one]);
    expect(drawnIds()).toEqual([]);
    engine.dispose();
    start([one], { server_time: iso(HOUR + 1) });
    expect(drawnIds()).toEqual([one.component_id]);
  });

  it('by hand closes the one that was named, else the last that can be closed', () => {
    const [a, fixed, b] = [item({ placement: 'INLINE_PRIMARY' }), item({ placement: 'INLINE_SECONDARY', dismissible: false }), popup({ dismissible: false })];
    start([a, fixed, b]);
    engine.dismiss(fixed.component_id);
    expect(drawnIds()).toHaveLength(3);
    engine.dismiss();
    expect(drawnIds()).not.toContain(b.component_id);
    engine.dismiss(a.component_id);
    expect(drawnIds()).toEqual([fixed.component_id]);
    engine.dismiss();
    expect(drawnIds()).toEqual([fixed.component_id]);
  });
});

describe('presses', () => {
  it('counts a press on a button as a press and as a press on a button, and as the goal when that is it', () => {
    const one = item({ values: { heading: 'Go', cta_label: 'Join', cta_url: '/join' }, suppress_after_conversion: true });
    start([one]);
    $('.wx-btn').click();
    expect(tracked('CTA_CLICK')).toEqual([one.component_id]);
    expect(tracked('CLICK')).toEqual([one.component_id]);
    expect(store.local.get('converted:campaign-1')).toBe('1');
    engine.dispose();
    start([one]);
    expect(drawnIds()).toEqual([]);
  });

  it('does not take a press for the goal when the goal is a form', () => {
    start([item({ goal: 'LEAD', values: { heading: 'Go', cta_label: 'Join', cta_url: '/join' } })]);
    $('.wx-btn').click();
    expect(store.local.get('converted:campaign-1')).toBeNull();
  });

  it('counts a press anywhere else in it, but not beside a dialog', () => {
    const one = popup();
    start([one]);
    $('dialog h2').click();
    expect(tracked('CLICK')).toEqual([one.component_id]);
    $('dialog').click();
    expect(tracked('CLICK')).toEqual([one.component_id]);
    expect(tracked('DISMISS')).toEqual([one.component_id]);
  });

  it('does not count typing in a form, and counts a sent form as the goal', async () => {
    const data = { submitWebsiteCampaignLead: { ok: true }, captchaChallenge: { token: 't', image: 'data:,' } };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve({ data }) }));
    const one = item({ type: 'LEAD_FORM', goal: 'LEAD', suppress_after_conversion: true, values: { heading: 'Call me', form_fields: ['EMAIL'] } });
    start([one]);
    $('form [name="name"]').click();
    expect(tracked('CLICK')).toEqual([]);
    $('form [name="name"]').dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(tracked('INTERACTION')).toEqual([one.component_id]);
    $<HTMLInputElement>('form [name="name"]').value = 'Asha';
    $<HTMLInputElement>('form [name="email"]').value = 'asha@duncit.com';
    $<HTMLInputElement>('form [name="consent"]').checked = true;
    $('form').dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
    expect(store.local.get('converted:campaign-1')).toBe('1');
  });

  it('takes a dialog away when its button leads to a part of the page behind it', () => {
    start([popup()]);
    $('dialog .wx-btn').click();
    expect($$('dialog')).toHaveLength(0);
    expect(tracked('DISMISS')).toEqual([]);
  });

  it('leaves a dialog open when its button leads elsewhere', () => {
    start([popup({ values: { heading: 'Stay', cta_label: 'Go', cta_url: '/elsewhere' } })]);
    $('dialog .wx-btn').click();
    expect($$('dialog')).toHaveLength(1);
  });
});

describe('being seen', () => {
  it('counts what is half on screen for a second, once', () => {
    const one = item({ frequency: 'ONCE_PER_SESSION' });
    start([one]);
    const node = engine.elementOf(one.component_id);
    onScreen(node, true, 0.2);
    vi.advanceTimersByTime(2000);
    onScreen(node, true, 0.6);
    vi.advanceTimersByTime(900);
    onScreen(node, false, 0);
    vi.advanceTimersByTime(2000);
    expect(tracked('IMPRESSION')).toEqual([]);
    onScreen(node, true, 0.6);
    vi.advanceTimersByTime(1000);
    expect(tracked('IMPRESSION')).toEqual([one.component_id]);
    expect(store.session.get(`session:${one.component_id}`)).toBe('1');
    onScreen(node, true, 1);
    vi.advanceTimersByTime(2000);
    expect(tracked('IMPRESSION')).toHaveLength(1);
  });

  it('counts a block taller than the window once it fills half of it', () => {
    const one = item();
    start([one]);
    onScreen(engine.elementOf(one.component_id), true, 0.1, globalThis.innerHeight);
    vi.advanceTimersByTime(1000);
    expect(tracked('IMPRESSION')).toEqual([one.component_id]);
  });

  it('counts dialogs, floating things, decoration and colours as they are shown', () => {
    const shown = [popup(), floating(), accent()];
    start(shown);
    expect(tracked('IMPRESSION').sort()).toEqual(shown.map((one) => one.component_id).sort());
  });

  it('counts at once in a browser that cannot say what is on screen', () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    const one = item();
    start([one]);
    expect(tracked('IMPRESSION')).toEqual([one.component_id]);
  });

  it('does not count a second view when it is drawn again in the same page view', () => {
    const one = floating({ max_views: 5 });
    start([one]);
    change({ reducedMotion: true });
    expect(tracked('IMPRESSION')).toHaveLength(1);
    expect(JSON.parse(store.local.get(`seen:${one.component_id}`) ?? '')).toEqual({ count: 1, last: NOW });
  });

  it('counts an occasion as eligible when it could show here, although something else won', () => {
    start([bar(), bar({ kind: 'OCCASION', entity_id: 'o-1' }), item({ kind: 'OCCASION', entity_id: 'o-2', devices: ['MOBILE'] }), item({ kind: 'OCCASION', entity_id: 'o-3', placement: 'PAGE' })]);
    expect(track.mock.calls.filter((call) => call[0] === 'ELIGIBLE').map((call) => call[1].entity_id)).toEqual(['o-1']);
  });
});

describe('interruptions', () => {
  it('waits for the privacy banner to be answered, and for nothing else on the page', async () => {
    const banner = consentBanner();
    const [dialog, button, inline] = [popup(), floating(), item()];
    start([dialog, button, inline]);
    await settle();
    expect(drawnIds()).toEqual([inline.component_id]);
    expect([dialog, button].map(reason)).toEqual(['WAITING_TRIGGER', 'WAITING_TRIGGER']);
    banner.hidden = true;
    await settle();
    expect(drawnIds()).toEqual([inline.component_id, dialog.component_id, button.component_id]);
  });

  it('forgets one that waited at the privacy banner and is no longer wanted', async () => {
    const banner = consentBanner();
    start([popup()]);
    engine.apply(config([]));
    banner.hidden = true;
    await settle();
    expect($$('dialog')).toHaveLength(0);
  });

  it('waits out the cooldown after another interruption', async () => {
    store.session.set('intrusive', JSON.stringify({ count: 1, last: NOW - 20_000 }));
    const one = popup();
    start([one]);
    await settle();
    expect(reason(one)).toBe('COOLDOWN');
    vi.advanceTimersByTime(9_999);
    expect($$('dialog')).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect($$('dialog')).toHaveLength(1);
    expect(JSON.parse(store.session.get('intrusive') ?? '')).toEqual({ count: 2, last: NOW + 10_000 });
  });

  it('shows no more in a session than the safeguards allow', async () => {
    store.session.set('intrusive', JSON.stringify({ count: 2, last: 0 }));
    const one = popup();
    start([one]);
    vi.advanceTimersByTime(HOUR);
    await settle();
    expect($$('dialog')).toHaveLength(0);
    expect(reason(one)).toBe('COOLDOWN');
  });

  it('opens one dialog at a time', () => {
    const [first, second] = [popup(), popup({ kind: 'OCCASION', type: 'GREETING_POPUP' })];
    start([first, second]);
    expect($$('dialog')).toHaveLength(1);
    $('dialog .wx-close').click();
    expect($$('dialog')).toHaveLength(0);
  });

  it('fires triggers by hand: one that is named, every one, or those that wait for this', () => {
    const [scrolls, delays, exits] = [
      floating({ trigger: 'SCROLL', scroll_percent: 90 }),
      floating({ group: 'FLOATING_BOTTOM_LEFT', trigger: 'DELAY', delay_seconds: 60 }),
      popup({ trigger: 'EXIT_INTENT' }),
    ];
    Object.defineProperty(document.documentElement, 'scrollHeight', { value: 9000, configurable: true });
    start([scrolls, delays, exits]);
    expect(drawnIds()).toEqual([]);
    engine.fire('EXIT_INTENT');
    expect(drawnIds()).toEqual([exits.component_id]);
    engine.fire(null, delays.component_id);
    expect(drawnIds()).toEqual([exits.component_id, delays.component_id]);
    engine.fire(null);
    expect(drawnIds()).toHaveLength(3);
    Object.defineProperty(document.documentElement, 'scrollHeight', { value: 0, configurable: true });
  });

  it('runs countdowns out by hand', async () => {
    const [a, b] = [item({ type: 'COUNTDOWN_BANNER', values: { heading: 'A', countdown_to: iso(HOUR) } }), item({ type: 'COUNTDOWN_BANNER', placement: 'INLINE_SECONDARY', values: { heading: 'B', countdown_to: iso(HOUR) } })];
    start([a, b]);
    engine.endCountdowns(a.component_id);
    await settle();
    expect(drawnIds()).toEqual([b.component_id]);
    engine.endCountdowns();
    await settle();
    expect(drawnIds()).toEqual([]);
  });
});

describe('when something goes wrong', () => {
  it('removes a component that cannot be drawn, reports it, and leaves the rest and the original alone', async () => {
    const [broken, fine] = [item({ type: 'VIDEO_BANNER', placement: 'HERO', group: 'HERO', values: { heading: 'x', video_url: 'javascript:1' } }), item()];
    const art = item({ kind: 'OCCASION', type: 'HERO_ARTWORK', placement: 'HERO', layer: 'DECORATION', group: 'HERO_ARTWORK', values: { image_desktop: image('a') } });
    start([broken, fine, art]);
    await settle();
    expect(drawnIds().sort()).toEqual([fine.component_id, art.component_id].sort());
    expect($('[data-wx-original]').hidden).toBe(false);
    expect($('.wx-hero-art').parentElement).toBe($('section[data-wx-anchor="HERO"]'));
    expect(track).toHaveBeenCalledWith('RENDER_ERROR', broken, null, 'Error: video_url');
    expect(state().errors).toEqual([{ component_id: broken.component_id, message: 'Error: video_url' }]);
    expect(reason(broken)).toBe('ERROR');
  });

  it('gives the place to the next when the first cannot be drawn', async () => {
    const [broken, next] = [floating({ values: { cta_label: 'Go', cta_url: 'nowhere' } }), floating()];
    start([broken, next]);
    await settle();
    expect(drawnIds()).toEqual([next.component_id]);
  });

  it('skips a type a newer server sends', async () => {
    const future = item({ type: 'HOLOGRAM' });
    start([future]);
    await settle();
    expect(state().errors).toEqual([{ component_id: future.component_id, message: 'Error: HOLOGRAM' }]);
  });

  it('reports what failed after it was drawn', async () => {
    const logo = item({ kind: 'OCCASION', type: 'LOGO_VARIANT', placement: 'HEADER', layer: 'THEME', group: 'LOGO', values: { logo_light: image('gone') } });
    start([logo]);
    $('.wx-logo').dispatchEvent(new Event('error'));
    await settle();
    expect($$('.wx-logo, [data-wx-logo]')).toHaveLength(0);
    expect(state().errors[0].message).toBe('Error: logo');
  });

  it('moves the decoration of the opening banner onto whichever banner is there', () => {
    const hero = item({ type: 'HERO_BANNER', placement: 'HERO', group: 'HERO', values: { heading: 'Dance' }, ends_at: iso(3000) });
    const art = item({ kind: 'OCCASION', type: 'HERO_ARTWORK', placement: 'HERO', layer: 'DECORATION', group: 'HERO_ARTWORK', values: { image_desktop: image('a') } });
    start([art, hero]);
    expect($('.wx-hero-art').parentElement).toBe($('.wx-hero'));
    vi.advanceTimersByTime(3011);
    expect($('.wx-hero-art').parentElement).toBe($('section[data-wx-anchor="HERO"]'));
  });

  it('does nothing more once it is gone, whatever was still on its way', async () => {
    start([bar({ type: 'COUNTDOWN_BANNER', values: { heading: 'Ends', countdown_to: iso(-1) } })]);
    engine.dispose();
    await settle();
    expect(states).toEqual([]);
    expect(drawnIds()).toEqual([]);
  });
});

describe('the edges of the window', () => {
  const root = (name: string) => document.documentElement.style.getPropertyValue(name);

  it('lifts what floats above the privacy banner, the bar, the pill and the pause button', async () => {
    const banner = consentBanner(true);
    const pill = document.createElement('div');
    pill.dataset.earnPill = '';
    document.body.append(pill);
    start([floating(), item({ type: 'STICKY_BOTTOM_BAR', placement: 'STICKY_BOTTOM', layer: 'FLOATING', group: 'STICKY_BOTTOM', values: { heading: 'Book', cta_label: 'Book', cta_url: '/b' } })]);
    await settle();
    box($('.wx-sticky'), { height: 64 });
    box(pill, { height: 56 });
    box(banner, { top: globalThis.innerHeight - 200, height: 180 });
    pill.className = 'is-visible';
    banner.hidden = false;
    await settle();
    expect(root('--wx-bottom-bar')).toBe('200px');
    expect(root('--wx-bottom-base')).toBe('264px');
    expect(root('--wx-bottom-left')).toBe('264px');
    expect(root('--wx-bottom-right')).toBe('332px');

    banner.hidden = true;
    await settle();
    expect(root('--wx-bottom-bar')).toBe('');
    expect(root('--wx-bottom-base')).toBe('64px');
  });

  it('stacks both corners in one column on a phone', () => {
    change({ width: 390 });
    const pill = document.createElement('div');
    pill.dataset.earnPill = '';
    pill.className = 'is-visible';
    document.body.append(pill);
    box(pill, { height: 56 });
    const left = floating({ group: 'FLOATING_BOTTOM_LEFT', values: { cta_label: 'Wishes', cta_url: '/w', position: 'BOTTOM_LEFT' } });
    start([left, floating()]);
    box(engine.elementOf(left.component_id) as HTMLElement, { height: 50 });
    globalThis.dispatchEvent(new Event('resize'));
    expect(root('--wx-bottom-left')).toBe('68px');
    expect(root('--wx-bottom-right')).toBe('130px');
  });

  it('keeps the site’s header below a bar for as long as the bar is on screen', async () => {
    start([bar()]);
    await settle();
    box($('.wx-bar'), { bottom: 44 });
    globalThis.dispatchEvent(new Event('resize'));
    expect(root('--wx-top')).toBe('44px');
    box($('.wx-bar'), { bottom: -300 });
    globalThis.dispatchEvent(new Event('scroll'));
    expect(root('--wx-top')).toBe('');
  });

  it('lays out again when something at an edge changes its size, and keeps the site’s own inline style', async () => {
    document.documentElement.style.setProperty('--site', '1');
    start([bar()]);
    await settle();
    box($('.wx-bar'), { bottom: 60 });
    for (const observer of resizeObservers) observer.callback();
    expect(root('--wx-top')).toBe('60px');
    engine.dispose();
    expect(document.documentElement.getAttribute('style')).toBe('--site: 1;');
  });

  it('writes the ink for words on the site’s own accent', () => {
    const style = document.createElement('style');
    document.head.append(style);
    style.textContent = ':root{--color-primary:#FF5757}';
    start([]);
    expect($('#wx-style').textContent).toContain(':root{--wx-site-on-primary:#000000}');
    expect($('#wx-style').textContent).toContain('.wx-bar');
  });
});

describe('variants and consent', () => {
  const variants = [
    { key: 'A', weight: 50, values: { heading: 'Control' } },
    { key: 'B', weight: 50, values: { heading: 'Other' } },
  ];

  it('draws the variant this visitor fell on and counts it under its key', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.9);
    const one = floating({ type: 'SLIDE_IN_CARD', values: { heading: 'Base' }, variants });
    start([one]);
    expect($('.wx-card h2').textContent).toBe('Other');
    expect(track).toHaveBeenCalledWith('IMPRESSION', one, 'B');
    engine.dismiss(one.component_id);
    expect(track).toHaveBeenCalledWith('DISMISS', one, 'B');
  });

  it('always shows the first variant in a preview', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.9);
    start([item({ variants })], { preview: true });
    expect($('.wx-banner h2').textContent).toBe('Control');
  });

  it('opens a dialog in a preview although the privacy banner is open', () => {
    consentBanner();
    start([popup()], { preview: true });
    expect($$('dialog')).toHaveLength(1);
  });

  it('forgets what analytics remembered when that consent is taken back, and nothing else', () => {
    start([]);
    store.local.set('variant:campaign-1', 'B');
    store.local.set('first:c:CLICK', '1');
    store.local.set('dismissed:c', '1');
    refuseAnalytics();
    expect([store.local.get('variant:campaign-1'), store.local.get('first:c:CLICK'), store.local.get('dismissed:c')]).toEqual([null, null, '1']);
  });

  it('keeps it when analytics stays allowed', () => {
    start([]);
    store.local.set('variant:campaign-1', 'B');
    allowAnalytics();
    expect(store.local.get('variant:campaign-1')).toBe('B');
  });
});
