// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfigRefused, fetchConfig, fetchPreview } from '../../src/experience/api';
import { bootExperience } from '../../src/experience/boot';
import { experienceCopy } from '../../src/experience/copy';
import { startSession, type Drawer } from '../../src/experience/session';
import { SETTINGS_ID } from '../../src/experience/settings-id';
import type { Disposer, WxConfig } from '../../src/experience/types';
import { WEBSITE_FALLBACK_FLAT, siteT } from '../../src/site-i18n';
import { $, $$, HOUR, NOW, allowAnalytics, closeBrowser, config, iso, item, onScreen, openBrowser, pageNow, settings, settle, word } from './helpers';

const answer = (body: unknown, status = 200) => ({ ok: status === 200, status, json: () => Promise.resolve(body) });
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  openBrowser();
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(closeBrowser);

const shell = (html = '<div data-wx-landing-state="loading"></div><div data-wx-landing-state="missing" hidden></div><div data-wx-landing-state="error" hidden></div><div data-wx-slot="PAGE"></div>') => {
  document.body.insertAdjacentHTML('beforeend', html);
};
const shown = () => $$('[data-wx-landing-state]').filter((part) => !part.hidden).map((part) => part.dataset.wxLandingState);

const hide = () => {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  document.dispatchEvent(new Event('visibilitychange'));
};
const show = () => {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  document.dispatchEvent(new Event('visibilitychange'));
};

describe('asking the server', () => {
  it('asks for one page of one website', async () => {
    fetchMock.mockResolvedValue(answer(config([])));
    await expect(fetchConfig(settings, '/about us')).resolves.toMatchObject({ v: 1 });
    expect(fetchMock).toHaveBeenCalledWith('https://api.test/wx/config?site=MAIN&path=%2Fabout+us', { credentials: 'omit' });
  });

  it('takes anything but a good answer for a refusal', async () => {
    fetchMock.mockResolvedValue(answer({}, 400));
    await expect(fetchConfig(settings, '/')).rejects.toMatchObject({ status: 400 });
    fetchMock.mockResolvedValue(answer({}, 401));
    await expect(fetchPreview(settings, 'forged', '/')).rejects.toBeInstanceOf(ConfigRefused);
  });

  it('sends a preview’s token in the body, and never keeps the answer', async () => {
    fetchMock.mockResolvedValue(answer({ preview: true }));
    await fetchPreview(settings, 'tok', '/about');
    expect(fetchMock).toHaveBeenCalledWith('https://api.test/wx/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: 'tok', path: '/about' }),
      credentials: 'omit',
      cache: 'no-store',
    });
  });
});

describe('one visit to one page', () => {
  let stop: Disposer;
  let drawers: { apply: ReturnType<typeof vi.fn>; dispose: ReturnType<typeof vi.fn> }[];
  let loadDrawer: ReturnType<typeof vi.fn<() => Promise<Drawer>>>;

  beforeEach(() => {
    drawers = [];
    loadDrawer = vi.fn(() => {
      const drawer = { apply: vi.fn(), dispose: vi.fn() };
      drawers.push(drawer);
      return Promise.resolve(drawer);
    });
  });
  afterEach(() => stop());

  const visit = async (first: WxConfig | Error) => {
    stop = startSession({ settings, path: '/', first: first instanceof Error ? Promise.reject(first) : Promise.resolve(first), loadDrawer, random: () => 0.5 });
    await settle();
  };

  it('never fetches the engine for a page with nothing to show', async () => {
    shell();
    await visit(config([]));
    expect(loadDrawer).not.toHaveBeenCalled();
    expect(shown()).toEqual(['missing']);
  });

  it('draws what the server sent', async () => {
    const sent = config([item()]);
    await visit(sent);
    expect(drawers[0].apply).toHaveBeenCalledWith(sent);
  });

  it('leaves the page as it is when the server does not answer, and says so on a page that is nothing without it', async () => {
    const before = pageNow();
    await visit(new ConfigRefused(503));
    expect(pageNow()).toEqual(before);
    expect(console.warn).toHaveBeenCalledWith('website experience was not loaded', expect.any(ConfigRefused));
    stop();
    shell();
    await visit(new Error('offline'));
    expect(shown()).toEqual(['error']);
  });

  it('asks once more when the answer is due to change, with everybody a little apart, and never polls', async () => {
    await visit(config([item()], { next_change_at: iso(60_000) }));
    fetchMock.mockResolvedValue(answer(config([])));
    vi.advanceTimersByTime(62_499);
    expect(fetchMock).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await settle();
    // Nothing is left to show: everything goes, down to the engine.
    expect(drawers[0].dispose).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(24 * HOUR);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does not ask again and again when the change it waited for has not come yet', async () => {
    const due = config([item()], { next_change_at: iso(1000) });
    await visit(due);
    fetchMock.mockResolvedValue(answer(due));
    vi.advanceTimersByTime(3500);
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(30_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(2500);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('asks again when a tab left alone for over a minute is shown again, and not sooner', async () => {
    await visit(config([item()]));
    fetchMock.mockResolvedValue(answer(config([item()])));
    show();
    hide();
    vi.advanceTimersByTime(59_000);
    show();
    expect(fetchMock).not.toHaveBeenCalled();
    hide();
    vi.advanceTimersByTime(61_000);
    show();
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(loadDrawer).toHaveBeenCalledTimes(1);
    expect(drawers[0].apply).toHaveBeenCalledTimes(2);
  });

  it('keeps what is drawn when a later answer fails', async () => {
    shell();
    await visit(config([item()]));
    fetchMock.mockRejectedValue(new Error('offline'));
    hide();
    vi.advanceTimersByTime(61_000);
    show();
    await settle();
    expect(drawers[0].dispose).not.toHaveBeenCalled();
    expect(shown()).toEqual(['loading']);
  });

  it('tries to fetch the engine again when it could not be fetched', async () => {
    loadDrawer.mockRejectedValueOnce(new Error('chunk'));
    await visit(config([item()]));
    expect(drawers).toHaveLength(0);
    fetchMock.mockResolvedValue(answer(config([item()])));
    hide();
    vi.advanceTimersByTime(61_000);
    show();
    await settle();
    expect(drawers).toHaveLength(1);
  });

  it('draws nothing once the visitor has left, whatever was still on its way', async () => {
    stop = startSession({ settings, path: '/', first: Promise.resolve(config([item()], { next_change_at: iso(1000) })), loadDrawer });
    stop();
    await settle();
    expect(loadDrawer).not.toHaveBeenCalled();

    const deliveries: ((drawer: Drawer) => void)[] = [];
    const late = { apply: vi.fn(), dispose: vi.fn() };
    loadDrawer.mockReturnValue(
      new Promise((resolve) => {
        deliveries.push(resolve);
      })
    );
    await visit(config([item()]));
    stop();
    for (const deliver of deliveries) deliver(late);
    await settle();
    expect(late.apply).not.toHaveBeenCalled();
    expect(late.dispose).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(HOUR);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('waits a random moment of its own unless it is told which', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    stop = startSession({ settings, path: '/', first: Promise.resolve(config([], { next_change_at: iso(1000) })), loadDrawer });
    await settle();
    fetchMock.mockResolvedValue(answer(config([])));
    vi.advanceTimersByTime(1000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('starting with the page', () => {
  let stop: Disposer = () => undefined;
  const early = globalThis as { duncitExperience?: Promise<unknown> };

  const page = () => {
    const holder = document.createElement('div');
    holder.id = SETTINGS_ID;
    holder.dataset.settings = JSON.stringify(settings);
    document.body.append(holder);
  };
  const arrive = async () => {
    stop = bootExperience();
    await vi.dynamicImportSettled();
    await settle();
  };
  const at = (url: string) => globalThis.history.replaceState(null, '', url);

  afterEach(() => {
    stop();
    delete early.duncitExperience;
    at('/');
  });

  it('does nothing on a page that was not set up for it', async () => {
    await arrive();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('uses the answer the page asked for as it opened, and asks for none of its own', async () => {
    page();
    const one = item();
    early.duncitExperience = Promise.resolve(config([one]));
    await arrive();
    expect(fetchMock).not.toHaveBeenCalled();
    expect($('[data-wx-id]').dataset.wxId).toBe(one.component_id);
    expect(early.duncitExperience).toBeUndefined();
  });

  it('takes everything off as the page is left and starts over when the browser brings it back', async () => {
    page();
    fetchMock.mockResolvedValue(answer(config([item()])));
    const before = pageNow();
    await arrive();
    expect($$('.wx-banner')).toHaveLength(1);
    globalThis.dispatchEvent(new Event('pagehide'));
    expect(pageNow()).toEqual(before);

    const back = (persisted: boolean) => globalThis.dispatchEvent(Object.assign(new Event('pageshow'), { persisted }));
    back(false);
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    back(true);
    await vi.dynamicImportSettled();
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect($$('.wx-banner')).toHaveLength(1);
  });

  it('counts what was seen for a visitor who allowed it, and shows the landing page it drew', async () => {
    page();
    shell();
    allowAnalytics();
    at('/campaign/diwali');
    const landing = item({ type: 'LANDING_PAGE', placement: 'PAGE', layer: 'PAGE', values: { heading: 'Diwali', body: 'x' }, ends_at: iso(60_000) });
    const banner = item();
    fetchMock.mockImplementation((url: string) => Promise.resolve(url.includes('/wx/config') ? answer(config([landing, banner])) : answer({ data: { recordWebsiteExperienceEvents: true } })));
    await arrive();
    expect(shown()).toEqual([]);
    onScreen($('.wx-banner'));
    vi.advanceTimersByTime(3000);
    const sent = fetchMock.mock.calls.filter(([url]) => url === settings.graphqlUrl).map((call) => JSON.parse(call[1].body).variables.input);
    expect(sent[0]).toMatchObject({ path: '/campaign/diwali', device: 'DESKTOP', site: 'MAIN' });
    expect(sent.flatMap((input) => input.events.map((event: { type: string }) => event.type))).toContain('IMPRESSION');

    vi.advanceTimersByTime(60_000);
    await settle();
    expect(shown()).toEqual(['missing']);
  });

  it('opens a preview from its token, out of search engines, and closes it without a trace', async () => {
    page();
    at('/?wx_preview=tok');
    const before = pageNow();
    fetchMock.mockResolvedValue(answer({ ...config([item()]), preview: true, portal_origin: 'https://marketing.duncit.com', expires_at: iso(HOUR) }));
    await arrive();
    expect(fetchMock).toHaveBeenCalledWith('https://api.test/wx/preview', expect.objectContaining({ body: JSON.stringify({ token: 'tok', path: '/' }) }));
    expect($<HTMLMetaElement>('meta[name="robots"]').content).toBe('noindex,nofollow');
    expect($('.wx-ribbon').textContent).toBe(word('preview.label'));
    expect($$('.wx-banner')).toHaveLength(1);
    stop();
    expect(pageNow()).toEqual(before);
  });

  it('says that a preview has expired and shows the site as it is', async () => {
    page();
    shell();
    at('/?wx_preview=old');
    early.duncitExperience = Promise.reject(new ConfigRefused(401));
    await arrive();
    expect($('.wx-ribbon').textContent).toBe(word('preview.expired'));
    expect(shown()).toEqual(['missing']);
    expect($$('[data-wx-id]')).toHaveLength(0);
    expect($('.wx-ribbon').getAttribute('role')).toBe('status');
  });

  it('opens no preview for somebody who has already left', async () => {
    page();
    at('/?wx_preview=tok');
    fetchMock.mockResolvedValue(answer({ ...config([item()]), preview: true, portal_origin: 'https://marketing.duncit.com', expires_at: iso(NOW) }));
    stop = bootExperience();
    stop();
    await vi.dynamicImportSettled();
    await settle();
    expect($$('.wx-ribbon, meta[name="robots"]')).toHaveLength(0);
  });
});

describe('the words', () => {
  it('are every one of them in the shipped bundle, the human check’s included', () => {
    const words = experienceCopy((key) => siteT(key));
    for (const value of [...Object.values(words).filter((one) => typeof one === 'string'), ...Object.values(words.captcha)]) {
      expect(value).not.toMatch(/^(website|captcha)\./);
      expect(value.length).toBeGreaterThan(0);
    }
    expect(WEBSITE_FALLBACK_FLAT['website.brand.experience.landing.missingHeading']).toEqual(expect.any(String));
  });
});
