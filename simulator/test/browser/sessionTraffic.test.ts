import { describe, expect, it, vi } from 'vitest';
import type { EventData, WorkerEvent } from '../../src/browser/events.ts';
import { GUARD_BINDING } from '../../src/browser/pageGuard.ts';
import { BrowserSession } from '../../src/browser/session.ts';
import { FakeBrowser } from '../helpers/browser.ts';
import { connectRequest, dial, readAll } from '../helpers/proxy.ts';
import { openSession } from '../helpers/sessions.ts';
import { specOf } from '../helpers/spec.ts';

const APP = 'https://app.duncit.test';

const eventsOf = (session: BrowserSession, category: WorkerEvent['category']): WorkerEvent[] =>
  session.events.after(0, 500).filter((event) => event.category === category);

interface RequestFacts {
  url?: string;
  method?: string;
  body?: string | null;
  navigation?: boolean;
  /** The frame it is for has a parent. */
  inner?: boolean;
  frame?: () => unknown;
  resource?: string;
  failure?: { errorText: string } | null;
}

const requestOf = (facts: RequestFacts) => ({
  url: () => facts.url ?? `${APP}/pods`,
  method: () => facts.method ?? 'GET',
  postData: () => facts.body ?? null,
  isNavigationRequest: () => facts.navigation ?? false,
  frame: facts.frame ?? (() => ({ parentFrame: () => (facts.inner ? {} : null) })),
  resourceType: () => facts.resource ?? 'fetch',
  failure: () => (facts.failure === undefined ? { errorText: 'net::ERR_FAILED' } : facts.failure),
});

interface Fulfilled {
  status: number;
  contentType: string;
  body: string;
}

const routeOf = () => ({
  continue: vi.fn(async () => undefined),
  abort: vi.fn(async (_code: string) => undefined),
  fulfill: vi.fn(async (_answer: Fulfilled) => undefined),
});

/** What became of one request: a stopped navigation is answered with a page saying why. */
async function send(browser: FakeBrowser, facts: RequestFacts, route = routeOf()): Promise<'continued' | 'aborted' | 'explained'> {
  await browser.context.onRoute?.(route, requestOf(facts));
  if (route.abort.mock.calls.length > 0) expect(route.abort).toHaveBeenCalledExactlyOnceWith('blockedbyclient');
  if (route.fulfill.mock.calls.length > 0) return 'explained';
  return route.continue.mock.calls.length > 0 ? 'continued' : 'aborted';
}

describe('requests', () => {
  it('to allowed hosts go on, and leave no trace', async () => {
    const { session, browser } = await openSession();
    expect(await send(browser, {})).toBe('continued');
    expect(await send(browser, { url: 'https://cdn.duncit.test/a.js', resource: 'script' })).toBe('continued');
    expect(await send(browser, { navigation: true })).toBe('continued');
    expect(eventsOf(session, 'SECURITY')).toEqual([]);
  });

  it('that are not allowed are stopped and logged, without their values', async () => {
    const { session, browser } = await openSession(specOf({ policy: { read_only: true } }));
    expect(await send(browser, { url: 'https://evil.test/collect?email=rahul@duncit.com', method: 'POST' })).toBe('aborted');
    expect(await send(browser, { url: 'https://cdn.duncit.test/page', navigation: true })).toBe('explained');
    expect(await send(browser, { method: 'POST', body: '{"query":"mutation { pay { id } }"}' })).toBe('aborted');
    expect(eventsOf(session, 'SECURITY').map(({ type, data }) => ({ type, data }))).toEqual([
      { type: 'BLOCKED_HOST', data: { method: 'POST', url: 'evil.test/collect?email=…' } },
      { type: 'BLOCKED_NAVIGATION', data: { method: 'GET', url: 'cdn.duncit.test/page' } },
      { type: 'BLOCKED_READ_ONLY', data: { method: 'POST', url: 'app.duncit.test/pods' } },
    ]);
  });

  it('of a frame inside the page may come from a resource host', async () => {
    const { browser } = await openSession();
    expect(await send(browser, { url: 'https://cdn.duncit.test/widget', navigation: true, inner: true })).toBe('continued');
  });

  it('that open a new tab have no frame yet, and are judged as a top navigation', async () => {
    const { session, browser } = await openSession();
    const frame = (): never => {
      throw new Error('Frame for this navigation request is not available, because the request was issued before the frame is created.');
    };
    expect(await send(browser, { url: `${APP}/terms`, navigation: true, frame })).toBe('continued');
    expect(await send(browser, { url: 'https://cdn.duncit.test/page', navigation: true, frame })).toBe('explained');
    expect(eventsOf(session, 'SECURITY').map((event) => event.type)).toEqual(['BLOCKED_NAVIGATION']);
  });

  it('that are stopped on the way to a new page show why, naming only the host', async () => {
    const { session, browser } = await openSession();
    const route = routeOf();
    expect(await send(browser, { url: 'https://evil.test/reset?token=abc', navigation: true }, route)).toBe('explained');
    const [answer] = route.fulfill.mock.calls[0];
    expect(answer).toMatchObject({ status: 403, contentType: 'text/html; charset=utf-8' });
    expect(answer.body).toContain('<strong>evil.test</strong> is not one of the hosts this application may open');
    expect(answer.body).not.toContain('token');
    expect(session.isOpen).toBe(true);
  });

  it('that leave by a form post are still refused outright', async () => {
    const { browser } = await openSession();
    expect(await send(browser, { url: 'https://evil.test/collect', method: 'POST', navigation: true })).toBe('aborted');
  });

  it('may open the pages the application links to, and only read them', async () => {
    const { session, browser } = await openSession(specOf({ policy: { link_hosts: ['legal.duncit.test'] } }));
    const frame = (): never => {
      throw new Error('no frame yet');
    };
    expect(await send(browser, { url: 'https://legal.duncit.test/policy/privacy-policy', navigation: true, frame })).toBe('continued');
    expect(await send(browser, { url: 'https://legal.duncit.test/style.css', resource: 'stylesheet' })).toBe('continued');
    expect(await send(browser, { url: 'https://legal.duncit.test/contact', method: 'POST' })).toBe('aborted');
    expect(eventsOf(session, 'SECURITY').map((event) => event.type)).toEqual(['BLOCKED_READ_ONLY']);
  });

  it('whose page is gone by then do not take the worker down', async () => {
    const { session, browser } = await openSession();
    const route = routeOf();
    route.continue.mockRejectedValueOnce(new Error('Target page, context or browser has been closed'));
    await expect(send(browser, {}, route)).resolves.toBe('continued');
    expect(session.isOpen).toBe(true);
  });
});

describe('the egress proxy', () => {
  it('reports what it refused, and nothing of what it allowed', async () => {
    const browser = new FakeBrowser();
    let proxyUrl = '';
    const launch = async (_spec: unknown, url: string) => {
      proxyUrl = url;
      return browser.asBrowser();
    };
    const session = await BrowserSession.open(specOf({ policy: { resource_hosts: ['localhost'] } }), { launch, allowPrivateNetwork: true });
    const ask = async (target: string): Promise<string> => {
      const socket = dial(Number(new URL(proxyUrl).port));
      socket.write(connectRequest(target));
      return readAll(socket);
    };
    expect(await ask('evil.test:443')).toContain('403 Forbidden');
    // Allowed, but nothing listens there.
    expect(await ask('localhost:9')).not.toContain('403');
    expect(eventsOf(session, 'SECURITY').map(({ type, data }) => ({ type, data }))).toEqual([
      { type: 'EGRESS_BLOCKED', data: { host: 'evil.test', port: 443, reason: 'HOST' } },
    ]);
    await session.close('TEST_OVER');
  });
});

describe('what a page logs', () => {
  it('is kept with contacts removed', async () => {
    const { session, browser } = await openSession();
    session.touch('HUMAN');
    browser.context.emit('console', { type: () => 'warning', text: () => 'Slow reply to rahul@duncit.com' });
    browser.context.emit('weberror', { error: () => new Error('x is undefined for 9876543210\n at app.js') });
    expect(eventsOf(session, 'CONSOLE')).toMatchObject([
      { type: 'WARNING', actor: 'HUMAN', data: { text: 'Slow reply to [contact]' } },
      { type: 'PAGE_ERROR', actor: 'HUMAN', data: { text: 'x is undefined for [number]' } },
    ]);
  });

  it('is its calls and documents, not its pictures', async () => {
    const { session, browser } = await openSession();
    const respond = (facts: RequestFacts, status: number): void => {
      browser.context.emit('response', { request: () => requestOf(facts), status: () => status });
    };
    respond({ resource: 'image' }, 200);
    respond({ resource: 'xhr', url: `${APP}/graphql?token=abc`, method: 'POST' }, 500);
    browser.context.emit('requestfailed', requestOf({ resource: 'font' }));
    browser.context.emit('requestfailed', requestOf({ resource: 'document' }));
    browser.context.emit('requestfailed', requestOf({ resource: 'websocket', failure: null }));
    expect(eventsOf(session, 'NETWORK').map(({ type, data }) => ({ type, data }))).toEqual([
      { type: 'RESPONSE', data: { method: 'POST', url: 'app.duncit.test/graphql?token=…', status: 500 } },
      { type: 'FAILED', data: { method: 'GET', url: 'app.duncit.test/pods', reason: 'net::ERR_FAILED' } },
      { type: 'FAILED', data: { method: 'GET', url: 'app.duncit.test/pods', reason: 'undefined' } },
    ]);
  });
});

describe('what a page reports of an interaction', () => {
  const reported = async (...payloads: unknown[]): Promise<{ type: string; data: EventData }[]> => {
    const { session, browser } = await openSession();
    const report = browser.context.bindings.get(GUARD_BINDING);
    for (const payload of payloads) report?.({}, payload);
    return eventsOf(session, 'INTERACTION').map(({ type, data }) => ({ type, data }));
  };

  it('is kept by name and place', async () => {
    const click = { type: 'CLICK', role: 'button', name: 'Join pod', test_id: 'join', placeholder: '', sensitive: false, x: 0.12345, y: 1 };
    expect(await reported(JSON.stringify(click))).toEqual([{ type: 'CLICK', data: { sensitive: false, role: 'button', name: 'Join pod', test_id: 'join', x: 0.123, y: 1 } }]);
  });

  it('is data: anything it did not promise is left out', async () => {
    const change = { type: 'CHANGE', role: 7, name: { deep: true }, test_id: null, placeholder: 'Email rahul@duncit.com', sensitive: 'yes', value: 'hunter2', x: -0.1, y: 1.1 };
    expect(await reported(JSON.stringify(change))).toEqual([{ type: 'CHANGE', data: { sensitive: false, placeholder: 'Email [contact]' } }]);
    expect(await reported(JSON.stringify({ type: 'SUBMIT', sensitive: true, x: 'left', y: 0 }))).toEqual([{ type: 'SUBMIT', data: { sensitive: true, y: 0 } }]);
  });

  it('is cut to 80 characters a field', async () => {
    const [event] = await reported(JSON.stringify({ type: 'CLICK', name: 'ab '.repeat(60) }));
    expect(String(event?.data.name)).toHaveLength(81);
  });

  it.each([
    ['is not text', { type: 'CLICK' }],
    ['is not JSON', '{"type":'],
    ['is nothing', 'null'],
    ['is a word', '"CLICK"'],
    ['is of another kind', JSON.stringify({ type: 'PAID' })],
    ['has no kind', '{}'],
    ['is too long', JSON.stringify({ type: 'CLICK', name: 'x'.repeat(2_000) })],
  ])('is ignored when it %s', async (_why, payload) => {
    expect(await reported(payload)).toEqual([]);
  });
});
