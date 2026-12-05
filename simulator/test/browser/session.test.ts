import { afterEach, describe, expect, it, vi } from 'vitest';
import { contextOptions } from '../../src/browser/launch.ts';
import { GUARD_BINDING } from '../../src/browser/pageGuard.ts';
import { BrowserSession, type SessionDeps } from '../../src/browser/session.ts';
import { WorkerError } from '../../src/errors.ts';
import { EgressProxy } from '../../src/net/egressProxy.ts';
import { FakeBrowser } from '../helpers/browser.ts';
import { openSession } from '../helpers/sessions.ts';
import { SESSION_ID, START_URL, specOf } from '../helpers/spec.ts';

afterEach(() => {
  vi.useRealTimers();
});

const typesOf = (session: BrowserSession): string[] => session.events.after(0, 500).map((event) => event.type);

describe('opening a session', () => {
  it('starts the browser behind its own proxy, on the start address', async () => {
    const browser = new FakeBrowser();
    const launch = vi.fn<SessionDeps['launch']>(async () => browser.asBrowser());
    const spec = specOf({ privacy: { selectors: ['.salary'], mask_personal_text: false }, policy: { read_only: true } });
    const session = await BrowserSession.open(spec, { launch, allowPrivateNetwork: false });
    expect(launch).toHaveBeenCalledExactlyOnceWith(spec, expect.stringMatching(/^http:\/\/127\.0\.0\.1:\d+$/));
    expect(browser.newContext).toHaveBeenCalledExactlyOnceWith(contextOptions(spec));
    expect(browser.context.setDefaultNavigationTimeout).toHaveBeenCalledExactlyOnceWith(30_000);
    expect(browser.context.addCookies).toHaveBeenCalledExactlyOnceWith([expect.objectContaining({ name: 'duncit_consent', domain: 'app.duncit.test', secure: true })]);
    expect([...browser.context.bindings.keys()]).toEqual([GUARD_BINDING]);
    expect(browser.context.scripts).toHaveLength(2);
    expect(browser.context.scripts[0]).toContain('"key":"duncit.consent"');
    expect(browser.context.scripts[1]).toContain('{"maskPersonalText":false,"selectors":[".salary"],"binding":"__duncitSimReport"}');
    expect(browser.context.route).toHaveBeenCalledExactlyOnceWith('**/*', expect.any(Function));
    expect(browser.page.goto).toHaveBeenCalledExactlyOnceWith(START_URL, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    expect(browser.page.screencast.start).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ size: { width: 780, height: 1688 } }));
    expect(session.events.after(0, 10)).toMatchObject([{ category: 'SESSION', type: 'STARTED', actor: 'SYSTEM', data: { browser: 'chromium', read_only: true } }]);
    expect(session.isOpen).toBe(true);
    expect(session.page).toBe(browser.page);
    expect(session.browserContext).toBe(browser.context);
    await session.close('TEST_OVER');
  });

  it('never starts a browser on an address that is not allowed', async () => {
    const launch = vi.fn<SessionDeps['launch']>();
    const opening = BrowserSession.open(specOf({ start_url: 'https://evil.test/' }), { launch, allowPrivateNetwork: false });
    await expect(opening).rejects.toMatchObject({ code: 'BLOCKED_NAVIGATION', status: 403 });
    expect(launch).not.toHaveBeenCalled();
  });

  it('fails in one line, with contacts removed, when the browser does not start', async () => {
    const closed = vi.spyOn(EgressProxy.prototype, 'close');
    const launch = vi.fn<SessionDeps['launch']>().mockRejectedValue(new Error('spawn failed for rahul@duncit.com\n  at launch'));
    const opening = BrowserSession.open(specOf(), { launch, allowPrivateNetwork: false });
    await expect(opening).rejects.toMatchObject({ code: 'LAUNCH_FAILED', status: 502, message: 'The browser could not start: spawn failed for [contact]' });
    expect(closed).toHaveBeenCalledOnce();
  });

  it('leaves no browser behind when the first page does not open', async () => {
    const browser = new FakeBrowser();
    browser.newContext.mockRejectedValueOnce(new WorkerError('NO_MEMORY', 'There is no memory left', 503));
    const opening = BrowserSession.open(specOf(), { launch: async () => browser.asBrowser(), allowPrivateNetwork: false });
    await expect(opening).rejects.toMatchObject({ code: 'NO_MEMORY', status: 503 });
    expect(browser.close).toHaveBeenCalledOnce();
  });
});

describe('closing a session', () => {
  it('stops the picture, the browser and the proxy, and answers for nothing after', async () => {
    const { session, browser } = await openSession();
    const { page } = browser;
    await session.close('USER_CLOSED');
    expect(page.screencast.stop).toHaveBeenCalledOnce();
    expect(browser.close).toHaveBeenCalledOnce();
    expect(session.isOpen).toBe(false);
    expect(() => session.page).toThrow(expect.objectContaining({ code: 'SESSION_CLOSED', status: 410 }));
    expect(() => session.browserContext).toThrow(expect.objectContaining({ code: 'SESSION_CLOSED', status: 410 }));
    expect(session.events.after(0, 100).at(-1)).toMatchObject({ type: 'CLOSED', actor: 'SYSTEM', data: { reason: 'USER_CLOSED' } });
  });

  it('is done even when the browser and the proxy complain', async () => {
    const { session, browser } = await openSession();
    browser.close.mockRejectedValueOnce(new Error('already gone'));
    vi.spyOn(EgressProxy.prototype, 'close').mockRejectedValueOnce(new Error('not running'));
    await expect(session.close('USER_CLOSED')).resolves.toBeUndefined();
    expect(session.isOpen).toBe(false);
  });

  it('notices a browser that went away by itself', async () => {
    const { session, browser } = await openSession();
    browser.crash();
    expect(session.isOpen).toBe(false);
    expect(typesOf(session)).toContain('BROWSER_CLOSED');
    expect(() => session.browserContext).toThrow(expect.objectContaining({ code: 'SESSION_CLOSED' }));
  });
});

describe('what a session says of itself', () => {
  it('is its page, its size and its state, with nothing personal', async () => {
    const { session, browser } = await openSession();
    browser.page.heading = 'Chat with rahul@duncit.com';
    browser.page.address = 'https://app.duncit.test/chat/9876543210?token=abc';
    browser.page.paint('frame');
    expect(await session.info()).toEqual({
      id: SESSION_ID,
      open: true,
      url: 'app.duncit.test/chat/[number]?token=…',
      title: 'Chat with [contact]',
      tabs: [{ index: 0, url: 'app.duncit.test/chat/[number]?token=…', active: true }],
      width: 390,
      height: 844,
      capture_width: 780,
      capture_height: 1688,
      guard_ok: true,
      started_at: new Date(session.startedAt).toISOString(),
      last_activity_at: new Date(session.lastActivityAt).toISOString(),
      frames: 1,
      viewers: 0,
      last_event: session.events.last,
    });
  });

  it('has no title when the page cannot say', async () => {
    const { session, browser } = await openSession();
    browser.page.title.mockRejectedValueOnce(new Error('navigating'));
    expect((await session.info()).title).toBe('');
  });

  it('is little once it is closed', async () => {
    const { session } = await openSession();
    await session.close('USER_CLOSED');
    expect(await session.info()).toMatchObject({ open: false, url: '', title: '', tabs: [] });
  });

  it('knows who acted last, and when', async () => {
    const { session } = await openSession();
    vi.useFakeTimers({ now: new Date('2030-01-01T00:00:00Z'), toFake: ['Date'] });
    session.touch('AI');
    expect(session.actor).toBe('AI');
    expect((await session.info()).last_activity_at).toBe('2030-01-01T00:00:00.000Z');
  });
});

describe('moving about', () => {
  it('goes to an allowed address, whole or relative to the page', async () => {
    const { session, browser } = await openSession();
    await session.goto('https://app.duncit.test/venues');
    expect(browser.page.goto).toHaveBeenLastCalledWith('https://app.duncit.test/venues', { waitUntil: 'domcontentloaded', timeout: 30_000 });
    await session.goto('/pods?city=delhi', 2_000);
    expect(browser.page.goto).toHaveBeenLastCalledWith('https://app.duncit.test/pods?city=delhi', { waitUntil: 'domcontentloaded', timeout: 2_000 });
  });

  it.each(['https://evil.test/?token=abc', '//evil.test/', 'javascript:alert(1)', 'file:///etc/passwd'])('refuses to go to %s, and says so', async (url) => {
    const { session, browser } = await openSession();
    await expect(session.goto(url)).rejects.toMatchObject({ code: 'BLOCKED_NAVIGATION', status: 403 });
    expect(browser.page.goto).toHaveBeenCalledOnce();
    const last = session.events.after(0, 100).at(-1);
    expect(last).toMatchObject({ category: 'SECURITY', type: 'BLOCKED_NAVIGATION' });
    expect(JSON.stringify(last)).not.toContain('abc');
  });

  it('goes back, forward and reloads', async () => {
    const { session, browser } = await openSession();
    await session.back();
    await session.forward();
    await session.reload();
    for (const move of [browser.page.goBack, browser.page.goForward, browser.page.reload]) expect(move).toHaveBeenCalledExactlyOnceWith({ waitUntil: 'domcontentloaded' });
  });

  it('turns the screen on its side and back', async () => {
    const { session, browser } = await openSession();
    expect(await session.rotate()).toEqual({ width: 844, height: 390 });
    expect(browser.page.setViewportSize).toHaveBeenLastCalledWith({ width: 844, height: 390 });
    expect(browser.page.screencast.start).toHaveBeenLastCalledWith(expect.objectContaining({ size: { width: 1688, height: 780 } }));
    expect(await session.info()).toMatchObject({ width: 844, height: 390, capture_width: 1688, capture_height: 780 });
    expect(await session.rotate()).toEqual({ width: 390, height: 844 });
    expect(session.events.after(0, 100).filter((event) => event.type === 'ROTATE').map((event) => event.data)).toEqual([
      { width: 844, height: 390 },
      { width: 390, height: 844 },
    ]);
  });
});

describe('the DevTools connection', () => {
  it('is opened once for a page, and anew for another', async () => {
    const { session, browser } = await openSession();
    const first = await session.cdp();
    expect(first).not.toBeNull();
    expect(await session.cdp()).toBe(first);
    const tab = browser.context.openTab();
    await vi.waitFor(() => expect(session.page).toBe(tab));
    expect(await session.cdp()).not.toBe(first);
  });

  it.each(['firefox', 'webkit'] as const)('is none on %s', async (browser) => {
    const { session, browser: started } = await openSession(specOf({ browser }));
    expect(await session.cdp()).toBeNull();
    expect(started.context.newCDPSession).not.toHaveBeenCalled();
  });
});

describe('the network', () => {
  const conditions = (browser: FakeBrowser): unknown => browser.context.cdps.get(browser.page)?.send.mock.calls.at(-1);

  it.each([
    ['FAST_4G', { offline: false, latency: 60, downloadThroughput: 1_200_000, uploadThroughput: 400_000 }],
    ['SLOW_4G', { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 90_000 }],
    ['SLOW_3G', { offline: false, latency: 400, downloadThroughput: 50_000, uploadThroughput: 50_000 }],
    ['OFFLINE', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 }],
  ] as const)('is %s from the start when the session asks for it', async (network, expected) => {
    const { browser } = await openSession(specOf({ network }));
    expect(browser.context.setOffline).toHaveBeenLastCalledWith(network === 'OFFLINE');
    expect(conditions(browser)).toEqual(['Network.emulateNetworkConditions', expected]);
  });

  it('is as it was again when a profile is taken off', async () => {
    const { session, browser } = await openSession(specOf({ network: 'SLOW_3G' }));
    await session.applyNetwork(session.page, 'NONE');
    expect(conditions(browser)).toEqual(['Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }]);
    expect(browser.context.setOffline).toHaveBeenLastCalledWith(false);
  });

  it('can only be cut, not slowed, on a browser without DevTools', async () => {
    const { session, browser } = await openSession(specOf({ browser: 'firefox', network: 'SLOW_4G' }));
    expect(browser.context.setOffline).toHaveBeenLastCalledWith(false);
    await session.applyNetwork(session.page, 'OFFLINE');
    expect(browser.context.setOffline).toHaveBeenLastCalledWith(true);
    expect(browser.context.newCDPSession).not.toHaveBeenCalled();
  });

  it('stays as it was last set when another tab opens', async () => {
    const { session, browser } = await openSession();
    await session.applyNetwork(session.page, 'OFFLINE');
    const tab = browser.context.openTab();
    await vi.waitFor(() => expect(browser.context.cdps.get(tab)?.send).toHaveBeenCalled());
    expect(browser.context.setOffline).toHaveBeenLastCalledWith(true);
    expect(browser.context.cdps.get(tab)?.send).toHaveBeenLastCalledWith('Network.emulateNetworkConditions', expect.objectContaining({ offline: true }));
  });
});
