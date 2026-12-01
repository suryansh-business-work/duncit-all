// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTracker, mayCount, silentTracker } from '../../src/experience/analytics';
import { memoryStore } from '../../src/experience/store';
import { allowAnalytics, closeBrowser, item, openBrowser, refuseAnalytics, settings, settle } from './helpers';

let fetchMock: ReturnType<typeof vi.fn>;
let tracker: ReturnType<typeof createTracker>;
let store: ReturnType<typeof memoryStore>;

const inputs = () => fetchMock.mock.calls.map((call) => JSON.parse((call[1] as { body: string }).body).variables.input);
const start = () => createTracker({ settings, path: '/about', store: store.local, device: () => 'MOBILE', slots: () => ['TOP_BAR', 'POPUP'] });
const hide = (state: DocumentVisibilityState) => {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
  document.dispatchEvent(new Event('visibilitychange'));
};

beforeEach(() => {
  openBrowser();
  store = memoryStore();
  fetchMock = vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve({ data: { recordWebsiteExperienceEvents: true } }) });
  vi.stubGlobal('fetch', fetchMock);
  tracker = start();
});
afterEach(() => {
  tracker.dispose();
  closeBrowser();
});

describe('figures', () => {
  it('sends nothing and remembers nothing without consent', () => {
    for (const choose of [() => undefined, refuseAnalytics]) {
      choose();
      expect(mayCount()).toBe(false);
      tracker.track('IMPRESSION', item(), null);
    }
    vi.advanceTimersByTime(10_000);
    tracker.flush();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(store.local.get('first:component-1:IMPRESSION')).toBeNull();
  });

  it('does not count afterwards what happened before consent was given', () => {
    const one = item();
    tracker.track('IMPRESSION', one, null);
    allowAnalytics();
    vi.advanceTimersByTime(10_000);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('gathers events for two seconds and names the page, the device and, once, its slots', () => {
    allowAnalytics();
    const one = item({ component_id: 'c-1', entity_id: 'e-1' });
    tracker.track('IMPRESSION', one, 'B');
    tracker.track('CLICK', one, 'B');
    expect(fetchMock).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.test/graphql');
    expect(init).toMatchObject({ method: 'POST', keepalive: false, headers: { 'x-consent': 'analytics', 'x-duncit-surface': 'WEBSITE', 'x-duncit-app': 'main-website' } });
    expect(inputs()[0]).toEqual({
      batch_id: expect.stringMatching(/^[\da-f-]{36}$/),
      site: 'MAIN',
      path: '/about',
      device: 'MOBILE',
      slots: ['TOP_BAR', 'POPUP'],
      events: [
        { type: 'IMPRESSION', kind: 'CAMPAIGN', entity_id: 'e-1', component_id: 'c-1', variant: 'B', first: true },
        { type: 'CLICK', kind: 'CAMPAIGN', entity_id: 'e-1', component_id: 'c-1', variant: 'B', first: true },
      ],
    });
    tracker.track('CLICK', one, 'B');
    vi.advanceTimersByTime(2000);
    expect(inputs()[1].slots).toBeUndefined();
    expect(inputs()[1].events[0].first).toBe(false);
    expect(inputs()[1].batch_id).not.toBe(inputs()[0].batch_id);
  });

  it('sends at once when twenty are waiting', () => {
    allowAnalytics();
    const one = item();
    for (let i = 0; i < 20; i += 1) tracker.track('CLICK', one, null);
    expect(inputs()[0].events).toHaveLength(20);
    vi.advanceTimersByTime(5000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('counts an impression once for a component, and an occasion as eligible once', () => {
    allowAnalytics();
    const [one, other] = [item({ kind: 'OCCASION', entity_id: 'o-1' }), item({ kind: 'OCCASION', entity_id: 'o-1' })];
    for (const component of [one, one, other]) {
      tracker.track('IMPRESSION', component, null);
      tracker.track('ELIGIBLE', component, null);
    }
    vi.advanceTimersByTime(2000);
    expect(inputs()[0].events.map((event: { type: string }) => event.type)).toEqual(['IMPRESSION', 'ELIGIBLE', 'IMPRESSION']);
  });

  it('sends what is left as the page is hidden, in a request that outlives it', () => {
    allowAnalytics();
    tracker.track('DISMISS', item(), null);
    hide('visible');
    expect(fetchMock).not.toHaveBeenCalled();
    hide('hidden');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ keepalive: true });
    vi.advanceTimersByTime(5000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('drops what waits when consent is taken back', () => {
    allowAnalytics();
    tracker.track('CLICK', item(), null);
    refuseAnalytics();
    vi.advanceTimersByTime(5000);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('cuts an error message short', () => {
    allowAnalytics();
    tracker.track('RENDER_ERROR', item(), null, 'x'.repeat(500));
    tracker.flush();
    expect(inputs()[0].events[0].message).toHaveLength(200);
  });

  it('tells Google Analytics too, when the page has it', () => {
    const gtag = vi.fn();
    vi.stubGlobal('gtag', gtag);
    allowAnalytics();
    tracker.track('CTA_CLICK', item({ component_id: 'c-1', entity_id: 'e-1' }), null);
    expect(gtag).toHaveBeenCalledWith('event', 'wx_cta_click', { wx_kind: 'CAMPAIGN', wx_entity: 'e-1', wx_component: 'c-1' });
  });

  it('does not try again when the network is down', async () => {
    allowAnalytics();
    fetchMock.mockRejectedValue(new Error('offline'));
    tracker.track('CLICK', item(), null);
    tracker.flush();
    await settle();
    expect(console.warn).toHaveBeenCalledWith('website experience figures were not sent', expect.any(Error));
    vi.advanceTimersByTime(60_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('sends what is left when it is let go of, and then listens no more', () => {
    allowAnalytics();
    tracker.track('CLICK', item(), null);
    tracker.dispose();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    tracker.track('CLICK', item(), null);
    hide('hidden');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('counts nothing at all in a preview', () => {
    allowAnalytics();
    silentTracker.track('CLICK', item(), null);
    silentTracker.flush();
    silentTracker.dispose();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
