import { readFile } from 'node:fs/promises';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SENSITIVE_FIELDS } from '../../src/browser/pageGuard.ts';
import type { BrowserSession, SessionInfo } from '../../src/browser/session.ts';
import type { WorkerEvent } from '../../src/browser/events.ts';
import { browserRoutes } from '../../src/http/browserRoutes.ts';
import type { FakePage } from '../helpers/browser.ts';
import { FakeLocator } from '../helpers/locator.ts';
import { serve, type TestApp } from '../helpers/server.ts';
import { guardAnswered, startManager, type TestManager } from '../helpers/sessions.ts';
import { SESSION_ID, specOf } from '../helpers/spec.ts';

const AT = `/sessions/${SESSION_ID}`;

let held: TestManager;
let app: TestApp;

const session = (): BrowserSession => held.manager.get(SESSION_ID);

/** The page of the open session, with whatever a test needs it to do. */
function page(extra: object = {}): FakePage {
  const found = held.browsers[0]?.page;
  if (!found) throw new Error('No browser was opened');
  return Object.assign(found, extra);
}

async function open(): Promise<void> {
  await app.post('/sessions', specOf());
  await guardAnswered(session());
}

beforeEach(async () => {
  held = await startManager();
  app = await serve(browserRoutes(held.manager));
});

describe('sessions', () => {
  it('open, are listed and described, and close with a reason', async () => {
    expect(await app.post<SessionInfo>('/sessions', specOf())).toMatchObject({ status: 200, body: { id: SESSION_ID, open: true, url: 'app.duncit.test/home', width: 390 } });
    const events = session().events;
    expect((await app.json<{ sessions: SessionInfo[] }>('/sessions')).body.sessions.map((info) => info.id)).toEqual([SESSION_ID]);
    expect((await app.json<SessionInfo>(AT)).body).toMatchObject({ id: SESSION_ID, title: 'Duncit' });
    expect(await app.json<unknown>(AT, { method: 'DELETE', body: JSON.stringify({ reason: 'USER_CLOSED' }) })).toEqual({ status: 200, body: { closed: true } });
    expect(events.after(0, 100).find((event) => event.type === 'CLOSED')?.data).toEqual({ reason: 'USER_CLOSED' });
    expect((await app.json(AT)).status).toBe(404);
  });

  it('close without a body, as asked for', async () => {
    await open();
    const events = session().events;
    expect((await app.json(AT, { method: 'DELETE' })).status).toBe(200);
    expect(events.after(0, 100).find((event) => event.type === 'CLOSED')?.data).toEqual({ reason: 'REQUESTED' });
  });

  it('refuse a spec that is not one, a reason that is free text, and a session that is not there', async () => {
    expect(await app.post('/sessions', { ...specOf(), browser: 'opera' })).toMatchObject({ status: 400, body: { error: { code: 'INVALID_REQUEST' } } });
    await open();
    expect((await app.json(AT, { method: 'DELETE', body: JSON.stringify({ reason: 'because rahul@duncit.com' }) })).status).toBe(400);
    expect((await app.json(AT)).status).toBe(200);
    expect(await app.json(`/sessions/${'f'.repeat(24)}`)).toMatchObject({ status: 404, body: { error: { message: 'Session not found' } } });
  });
});

describe('driving', () => {
  beforeEach(open);

  it('signs in, or says a person must', async () => {
    const request = { adapter: 'HUMAN', login_url: 'https://app.duncit.test/login', storage_key: 'token', graphql_url: 'https://app.duncit.test/graphql' };
    expect(await app.post<unknown>(`${AT}/login`, request)).toEqual({ status: 200, body: { status: 'AUTHENTICATION_REQUIRED', code: 'HUMAN_SIGN_IN', identity: null } });
    expect(page().goto).toHaveBeenLastCalledWith('https://app.duncit.test/login', expect.anything());
  });

  it('says whose session it is, or that it is nobody’s', async () => {
    page({ evaluate: vi.fn(async () => '') });
    expect(await app.post<unknown>(`${AT}/identity`, { storage_key: 'token', graphql_url: 'https://app.duncit.test/graphql' })).toEqual({ status: 200, body: { identity: null } });
    expect((await app.post(`${AT}/identity`, { storage_key: 'no spaces allowed' })).status).toBe(400);
  });

  it('runs steps for whoever asked, and answers with what happened and where it left off', async () => {
    const answer = await app.post<{ results: { ok: boolean }[]; info: SessionInfo }>(`${AT}/steps`, { actor: 'AI', steps: [{ action: 'NAVIGATE', url: '/pods' }, { action: 'RELOAD' }] });
    expect(answer.body.results.map((result) => result.ok)).toEqual([true, true]);
    expect(answer.body.info.url).toBe('app.duncit.test/pods');
    expect(session().actor).toBe('AI');
  });

  it('files a person’s steps under them unless told otherwise, and takes between 1 and 40', async () => {
    await app.post(`${AT}/steps`, { steps: [{ action: 'RELOAD' }] });
    expect(session().actor).toBe('HUMAN');
    expect((await app.post(`${AT}/steps`, { steps: [] })).status).toBe(400);
    expect((await app.post(`${AT}/steps`, { steps: Array.from({ length: 41 }, () => ({ action: 'RELOAD' })) })).status).toBe(400);
  });

  it('applies a hand’s input in order', async () => {
    const done: string[] = [];
    page({ keyboard: { down: async (key: string) => done.push(`down ${key}`), insertText: async (words: string) => done.push(`text ${words}`) } });
    const answer = await app.post<unknown>(`${AT}/input`, { events: [{ kind: 'KEY', action: 'down', key: 'Shift' }, { kind: 'TEXT', text: 'hi' }] });
    expect(answer).toEqual({ status: 200, body: { applied: 2 } });
    expect(done).toEqual(['down Shift', 'text hi']);
    expect(session().actor).toBe('HUMAN');
    expect((await app.post(`${AT}/input`, { events: [] })).status).toBe(400);
  });

  it('changes the network, and refuses one it does not know', async () => {
    expect(await app.post<SessionInfo>(`${AT}/network`, { profile: 'OFFLINE' })).toMatchObject({ status: 200, body: { id: SESSION_ID } });
    expect(held.browsers[0]?.context.setOffline).toHaveBeenLastCalledWith(true);
    expect((await app.post(`${AT}/network`, { profile: '5G' })).status).toBe(400);
  });

  it('spools a file for an upload step of this session only', async () => {
    const answer = await app.json<{ file: string }>(`${AT}/files/photo%201.jpg`, { method: 'POST', body: 'picture' });
    expect(answer.status).toBe(200);
    const element = new FakeLocator();
    page({ getByTestId: () => element });
    await app.post(`${AT}/steps`, { steps: [{ action: 'UPLOAD', target: { test_id: 'photo' }, file: answer.body.file }] });
    const [uploaded] = element.setInputFiles.mock.calls[0] ?? [];
    expect(uploaded).toMatch(/photo 1\.jpg$/);
    expect(await readFile(String(uploaded), 'utf8')).toBe('picture');
    const unknown = { action: 'UPLOAD', target: { test_id: 'photo' }, file: '11111111-2222-3333-4444-555555555555' };
    expect((await app.post<{ results: unknown[] }>(`${AT}/steps`, { steps: [unknown] })).body.results).toMatchObject([{ ok: false, code: 'NOT_FOUND' }]);
  });

  it.each(['..%2Fescape.txt', '.env', 'a%2Fb.txt', `${'x'.repeat(121)}`])('refuses the file name %s', async (name) => {
    expect(await app.json(`${AT}/files/${name}`, { method: 'POST', body: 'x' })).toMatchObject({ status: 400, body: { error: { code: 'INVALID_FILE_NAME' } } });
  });

  it('refuses a file over 50 MB', async () => {
    const answer = await app.json(`${AT}/files/big.bin`, { method: 'POST', body: Buffer.alloc(50 * 1024 * 1024 + 1) });
    expect(answer).toMatchObject({ status: 413, body: { error: { code: 'FILE_TOO_LARGE' } } });
  });
});

describe('looking', () => {
  beforeEach(open);

  it('describes the page with contacts removed, line by line', async () => {
    page({ ariaSnapshot: vi.fn(async () => '- heading "Hi rahul@duncit.com"\n- button "Pay" [ref=e2]') });
    expect(await app.json<unknown>(`${AT}/snapshot`)).toEqual({
      status: 200,
      body: { url: 'app.duncit.test/home', title: 'Duncit', snapshot: '- heading "Hi [contact]"\n- button "Pay" [ref=e2]', truncated: false },
    });
  });

  it('cuts a description that is too long, and says so', async () => {
    page({ ariaSnapshot: vi.fn(async () => '- text: ok\n'.repeat(3_000)) });
    const { body } = await app.json<{ snapshot: string; truncated: boolean }>(`${AT}/snapshot`);
    expect(body.truncated).toBe(true);
    expect(body.snapshot.length).toBeLessThanOrEqual(24_000);
  });

  it('takes a picture with every sensitive field covered in a neutral colour', async () => {
    const screenshot = vi.fn(async (_options: unknown) => Buffer.from('jpeg'));
    const covered = new FakeLocator();
    const locator = vi.fn((_selector: string) => covered);
    page({ screenshot, locator });
    const answer = await app.call(`${AT}/screenshot`);
    expect(answer.headers.get('content-type')).toBe('image/jpeg');
    expect(answer.headers.get('cache-control')).toBe('no-store');
    expect(await answer.text()).toBe('jpeg');
    expect(locator).toHaveBeenCalledExactlyOnceWith(SENSITIVE_FIELDS);
    expect(screenshot).toHaveBeenCalledExactlyOnceWith({ type: 'jpeg', quality: 82, scale: 'css', fullPage: false, mask: [covered], maskColor: '#3a3a3a', timeout: 15_000 });
    await app.call(`${AT}/screenshot?scale=device&full=true`);
    expect(screenshot).toHaveBeenLastCalledWith(expect.objectContaining({ scale: 'device', fullPage: true }));
  });

  it.each(['snapshot', 'screenshot'])('gives no %s while the privacy guard has not answered', async (what) => {
    const asked = vi.fn();
    page({ guard: false, ariaSnapshot: asked, screenshot: asked }).navigate('https://app.duncit.test/profile');
    expect(await app.json(`${AT}/${what}`)).toMatchObject({ status: 409, body: { error: { code: 'PRIVACY_GUARD' } } });
    expect(asked).not.toHaveBeenCalled();
  });

  it('reads the events after the last one seen, up to a limit', async () => {
    const all = (await app.json<{ events: WorkerEvent[]; last: number }>(`${AT}/events`)).body;
    expect(all.events.length).toBeGreaterThanOrEqual(1);
    expect(all.last).toBe(session().events.last);
    for (let index = 0; index < 3; index += 1) session().events.add('CONSOLE', `LOG_${index}`, 'HUMAN');
    const types = async (query: string): Promise<string[]> => (await app.json<{ events: WorkerEvent[] }>(`${AT}/events?${query}`)).body.events.map((event) => event.type);
    expect(await types(`after=${all.last}`)).toEqual(['LOG_0', 'LOG_1', 'LOG_2']);
    expect(await types(`after=${all.last}&limit=2`)).toEqual(['LOG_0', 'LOG_1']);
    expect(await types('after=-1&limit=1')).toEqual([all.events[0]?.type]);
    expect((await types(`after=${all.last}&limit=many`)).length).toBe(3);
  });

  it('streams the live picture', async () => {
    page().paint('frame');
    const answer = await app.call(`${AT}/frames?fps=5`);
    const reader = answer.body?.getReader();
    const first = await reader?.read();
    expect(Buffer.from(first?.value ?? []).subarray(4).toString()).toBe('frame');
    expect(session().capture.viewers).toBe(1);
    await reader?.cancel();
    await vi.waitFor(() => expect(session().capture.viewers).toBe(0));
  });
});
