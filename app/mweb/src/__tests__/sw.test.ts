/**
 * The service worker: the script that runs with no page open.
 *
 * It is loaded once, as the browser loads it, against a stand-in for the worker
 * it runs in, and every event is delivered to the listeners it registered.
 *
 * What matters most is the last part. A push opens whatever it links to, campaign
 * or not; a campaign's link on one of our pages carries the campaign so the page
 * can report it, and one that leaves the app is kept, because no page of ours
 * will be there to say it was followed.
 */
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

type Listener = (event: Record<string, unknown>) => void;

const listeners = new Map<string, Listener>();
const ORIGIN = 'https://m.duncit.test';
/** A plain script, as it is served: there is no module of it to import by name. */
const WORKER = pathToFileURL(resolve(process.cwd(), 'public/sw.js')).href;

const cache = { addAll: vi.fn(), put: vi.fn() };
const caches = { open: vi.fn(), keys: vi.fn(), delete: vi.fn(), match: vi.fn() };
const clients = { matchAll: vi.fn(), claim: vi.fn(), openWindow: vi.fn() as ReturnType<typeof vi.fn> | undefined };
const registration = { showNotification: vi.fn() };
const skipWaiting = vi.fn();
const fetched = vi.fn();

/** Deliver an event, and wait for what the worker asked the browser to wait for. */
async function deliver(type: string, event: Record<string, unknown> = {}) {
  const waits: unknown[] = [];
  let answer: unknown;
  listeners.get(type)?.({ ...event, waitUntil: (work: unknown) => waits.push(work), respondWith: (response: unknown) => { answer = response; } });
  await Promise.all(waits);
  return { answer: await answer, waited: waits.length };
}

const ok = (over: Record<string, unknown> = {}) => ({ status: 200, type: 'basic', clone: () => 'copy', ...over });
const request = (url: string, over: Record<string, unknown> = {}) => ({ method: 'GET', url, mode: 'cors', ...over });

beforeAll(async () => {
  vi.stubGlobal('self', { location: { origin: ORIGIN }, addEventListener: (type: string, listener: Listener) => listeners.set(type, listener) });
  vi.stubGlobal('caches', caches);
  vi.stubGlobal('clients', clients);
  vi.stubGlobal('registration', registration);
  vi.stubGlobal('skipWaiting', skipWaiting);
  vi.stubGlobal('fetch', fetched);
  vi.stubGlobal('Response', class { static error() { return 'network error'; } });
  await import(/* @vite-ignore */ WORKER);
});

afterAll(() => vi.unstubAllGlobals());

beforeEach(() => {
  vi.clearAllMocks();
  caches.open.mockResolvedValue(cache);
  caches.keys.mockResolvedValue([]);
  caches.match.mockResolvedValue(undefined);
  cache.addAll.mockResolvedValue(undefined);
  cache.put.mockResolvedValue(undefined);
  clients.matchAll.mockResolvedValue([]);
  clients.openWindow = vi.fn().mockResolvedValue('window');
  fetched.mockResolvedValue(ok());
});

describe('installing', () => {
  it('keeps the shell, and goes on when part of it cannot be fetched', async () => {
    await deliver('install');
    expect(cache.addAll).toHaveBeenCalledWith(['/', '/index.html', '/manifest.webmanifest']);
    cache.addAll.mockRejectedValueOnce(new Error('offline'));
    await deliver('install');
    expect(skipWaiting).toHaveBeenCalledTimes(2);
  });

  it('clears what an older one kept, and never the clicks that were not reported yet', async () => {
    caches.keys.mockResolvedValue(['duncit-shell-v1', 'duncit-shell-v2', 'duncit-campaign-clicks']);
    await deliver('activate');
    expect(caches.delete.mock.calls).toEqual([['duncit-shell-v1']]);
    expect(clients.claim).toHaveBeenCalled();
  });
});

describe('fetching', () => {
  it.each([
    ['a write', request(`${ORIGIN}/x`, { method: 'POST' })],
    ['the API', request(`${ORIGIN}/graphql`)],
    ['another site', request('https://elsewhere.test/a.js')],
  ])('leaves %s alone', async (_what, req) => {
    expect((await deliver('fetch', { request: req })).answer).toBeUndefined();
    expect(fetched).not.toHaveBeenCalled();
  });

  it('opens a page from the network and keeps a copy, or from what it kept when there is none', async () => {
    const page = request(`${ORIGIN}/pods`, { mode: 'navigate' });
    const response = ok();
    fetched.mockResolvedValueOnce(response);
    expect((await deliver('fetch', { request: page })).answer).toBe(response);
    await vi.waitFor(() => expect(cache.put).toHaveBeenCalledWith(page, 'copy'));

    caches.open.mockRejectedValueOnce(new Error('full'));
    expect((await deliver('fetch', { request: page })).answer).toMatchObject({ status: 200 });

    fetched.mockRejectedValue(new Error('offline'));
    caches.match.mockImplementation(async (key: unknown) => (key === '/index.html' ? 'shell' : undefined));
    expect((await deliver('fetch', { request: page })).answer).toBe('shell');
    caches.match.mockImplementation(async (key: unknown) => (key === '/' ? 'home' : undefined));
    expect((await deliver('fetch', { request: page })).answer).toBe('home');
    caches.match.mockResolvedValue(undefined);
    expect((await deliver('fetch', { request: page })).answer).toBe('network error');
  });

  it('serves an asset it has at once and refreshes it behind, or fetches one it has not', async () => {
    const asset = request(`${ORIGIN}/a.js`);
    caches.match.mockResolvedValueOnce('cached');
    expect((await deliver('fetch', { request: asset })).answer).toBe('cached');
    await vi.waitFor(() => expect(cache.put).toHaveBeenCalledWith(asset, 'copy'));

    const response = ok();
    fetched.mockResolvedValueOnce(response);
    expect((await deliver('fetch', { request: asset })).answer).toBe(response);
    caches.open.mockRejectedValueOnce(new Error('full'));
    expect((await deliver('fetch', { request: asset })).answer).toMatchObject({ status: 200 });

    cache.put.mockClear();
    const opaque = ok({ type: 'opaque' });
    fetched.mockResolvedValueOnce(opaque);
    expect((await deliver('fetch', { request: asset })).answer).toBe(opaque);
    fetched.mockResolvedValueOnce(null);
    expect((await deliver('fetch', { request: asset })).answer).toBeNull();
    await Promise.resolve();
    expect(cache.put).not.toHaveBeenCalled();

    fetched.mockRejectedValueOnce(new Error('offline'));
    expect((await deliver('fetch', { request: asset })).answer).toBe('network error');
    fetched.mockRejectedValueOnce(new Error('offline'));
    caches.match.mockResolvedValueOnce('cached');
    expect((await deliver('fetch', { request: asset })).answer).toBe('cached');
  });
});

describe('a push', () => {
  const push = (data: unknown) => ({ data: { json: () => data, text: () => 'plain words' } });

  it('is shown, and told to the pages that are open', async () => {
    const page = { postMessage: vi.fn(), visibilityState: 'hidden', focused: false };
    clients.matchAll.mockResolvedValue([page]);
    await deliver('push', push({ title: 'Pods', body: 'See', image: 'i.png', link: '/earn', id: 'n1', campaign_id: 'c1' }));
    expect(registration.showNotification).toHaveBeenCalledWith('Pods', expect.objectContaining({ body: 'See', image: 'i.png', data: { link: '/earn', id: 'n1', campaign_id: 'c1' }, renotify: false }));
    expect(page.postMessage).toHaveBeenCalledWith({ type: 'PUSH_RECEIVED', payload: expect.objectContaining({ title: 'Pods', campaign_id: 'c1' }) });
  });

  it('has no campaign when it is not one’s, and something to say when it said nothing', async () => {
    await deliver('push', push({}));
    expect(registration.showNotification).toHaveBeenLastCalledWith('Duncit', expect.objectContaining({ body: '', data: { link: '/', id: null, campaign_id: null } }));
    await deliver('push', { data: null });
    expect(registration.showNotification).toHaveBeenLastCalledWith('Duncit', expect.objectContaining({ body: '' }));
    await deliver('push', { data: { json: () => { throw new Error('not json'); }, text: () => 'plain words' } });
    expect(registration.showNotification).toHaveBeenLastCalledWith('Duncit', expect.objectContaining({ body: 'plain words' }));
  });

  it('for a chat is left to the page that is in front, and shown otherwise', async () => {
    const chat = push({ title: 'Asha', tag: 'chat:pod:1' });
    clients.matchAll.mockResolvedValue([{ postMessage: vi.fn(), visibilityState: 'visible', focused: true }]);
    await deliver('push', chat);
    expect(registration.showNotification).not.toHaveBeenCalled();
    clients.matchAll.mockResolvedValue([{ postMessage: vi.fn(), visibilityState: 'visible', focused: false }]);
    await deliver('push', chat);
    expect(registration.showNotification).toHaveBeenCalledWith('Asha', expect.objectContaining({ tag: 'chat:pod:1', renotify: true }));
  });
});

describe('a push that is tapped', () => {
  const tap = async (data: unknown) => {
    const close = vi.fn();
    await deliver('notificationclick', { notification: { close, data } });
    expect(close).toHaveBeenCalled();
  };
  const opened = () => clients.openWindow?.mock.calls.map(([target]) => target);

  it('opens its link as it is when it belongs to no campaign', async () => {
    await tap({ link: '/chats/1' });
    await tap({ link: 'https://duncit.test/blog' });
    await tap({});
    await tap(undefined);
    expect(opened()).toEqual(['/chats/1', 'https://duncit.test/blog', '/', '/']);
    expect(cache.put).not.toHaveBeenCalled();
  });

  it('says which campaign it is on a page of ours, beside whatever the link already said', async () => {
    await tap({ link: '/pod-ideas', campaign_id: 'c1' });
    await tap({ link: '/club/runners?tab=pods#top', campaign_id: 'c1' });
    await tap({ link: `${ORIGIN}/earn`, campaign_id: 'c1' });
    await tap({ link: null, campaign_id: 'c1' });
    expect(opened()).toEqual(['/pod-ideas?dcn=c1', '/club/runners?tab=pods&dcn=c1#top', '/earn?dcn=c1', '/?dcn=c1']);
    expect(cache.put).not.toHaveBeenCalled();
  });

  it('opens a link that leaves the app untouched, and keeps that it was followed', async () => {
    await tap({ link: 'https://forms.test/a?x=1', campaign_id: 'c 1' });
    expect(opened()).toEqual(['https://forms.test/a?x=1']);
    expect(caches.open).toHaveBeenCalledWith('duncit-campaign-clicks');
    expect(cache.put).toHaveBeenCalledWith('/?dcn=c%201', expect.anything());
  });

  it('opens it all the same when that cannot be kept, or the link makes no sense', async () => {
    caches.open.mockRejectedValueOnce(new Error('full'));
    await tap({ link: 'https://forms.test/a', campaign_id: 'c1' });
    await tap({ link: 'https://%', campaign_id: 'c1' });
    expect(opened()).toEqual(['https://forms.test/a', 'https://%']);
  });

  it('goes to the tab that is open, and opens one only when there is none', async () => {
    const tab = { focus: vi.fn(), navigate: vi.fn().mockRejectedValue(new Error('not ours')) };
    clients.matchAll.mockResolvedValue([{}, tab]);
    await tap({ link: '/pod-ideas', campaign_id: 'c1' });
    expect(tab.navigate).toHaveBeenCalledWith('/pod-ideas?dcn=c1');
    expect(tab.focus).toHaveBeenCalled();
    expect(opened()).toEqual([]);

    clients.matchAll.mockResolvedValue([]);
    clients.openWindow = undefined;
    await expect(tap({ link: '/pod-ideas' })).resolves.toBeUndefined();
  });
});
