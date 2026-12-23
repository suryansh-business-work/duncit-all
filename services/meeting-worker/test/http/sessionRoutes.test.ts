import { writeFile } from 'node:fs/promises';
import { describe, expect, it, vi } from 'vitest';
import { segmentPath } from '../../src/audio/segments.ts';
import { sessionRoutes } from '../../src/http/sessionRoutes.ts';
import { SessionManager } from '../../src/sessions/manager.ts';
import type { SessionView } from '../../src/sessions/session.ts';
import { FakeMeetPage, PRE_JOIN, harness, inCall, sequence, tempDir, wavBytes } from '../helpers/meet.ts';
import { serve } from '../helpers/server.ts';

const MB = 1024 * 1024;

const BODY = {
  id: 'sess_001',
  meeting_url: 'https://meet.google.com/abc-defg-hij',
  display_name: 'Duncit Notetaker',
  max_minutes: 30,
  segment_seconds: 60,
  alone_minutes: 5,
  consent_message: 'Recording for notes',
};

/** A worker whose sessions get into the call and stay there until told to leave. */
async function worker(maxSessions = 1, free = 500 * MB) {
  const world = harness([new FakeMeetPage(sequence(PRE_JOIN, inCall(2)))]);
  const advance = world.deps.sleep;
  world.deps.sleep = async (ms, signal) => {
    if (world.capture.mock.calls.length === 0) return advance(ms, signal);
    await new Promise<void>((resolve) => {
      if (signal.aborted) resolve();
      signal.addEventListener('abort', () => resolve());
    });
  };
  const manager = new SessionManager({ maxSessions, workDir: await tempDir(), minFreeMb: 100, ttlMs: 60_000, deps: world.deps, freeBytes: async () => free });
  const app = await serve(sessionRoutes(manager));
  const post = (body: unknown) => app.json<SessionView & { error: { code: string; fields?: { path: string }[] } }>('/sessions', { method: 'POST', body: JSON.stringify(body) });
  return { ...app, manager, post };
}

describe('POST /sessions', () => {
  it('starts a session and answers 201 with its view', async () => {
    const { post, manager } = await worker();
    const answer = await post(BODY);
    expect(answer.status).toBe(201);
    expect(answer.body).toMatchObject({ id: 'sess_001', reason_code: null, segments: [], recorded_seconds: 0 });
    await vi.waitFor(() => expect(manager.get('sess_001').state).toBe('IN_MEETING'));
    await manager.shutdown();
  });

  it('answers 400 with the fields that are wrong', async () => {
    const { post } = await worker();
    const answer = await post({ ...BODY, meeting_url: 'https://zoom.us/j/1', max_minutes: 1 });
    expect(answer.status).toBe(400);
    expect(answer.body.error.fields?.map((field) => field.path)).toEqual(['meeting_url', 'max_minutes']);
  });

  it('answers 409 to the same id, 429 when every slot is busy and 507 when the disk is full', async () => {
    const { post, manager } = await worker();
    await post(BODY);
    expect((await post(BODY)).body.error.code).toBe('DUPLICATE');
    const busy = await post({ ...BODY, id: 'sess_002' });
    expect([busy.status, busy.body.error.code]).toEqual([429, 'AT_CAPACITY']);
    await manager.shutdown();
    const full = await (await worker(1, 10 * MB)).post(BODY);
    expect([full.status, full.body.error.code]).toEqual([507, 'DISK_FULL']);
  });

  it('answers 401 without the secret', async () => {
    const { base } = await worker();
    expect((await fetch(`${base}/sessions`, { method: 'POST', body: JSON.stringify(BODY) })).status).toBe(401);
    expect((await fetch(`${base}/sessions/sess_001`)).status).toBe(401);
  });
});

describe('a session’s segments', () => {
  it('serves a finished segment as WAV, refuses the one being written, and deletes on request', async () => {
    const { post, manager, call, json } = await worker();
    await post(BODY);
    const session = manager.get('sess_001');
    await vi.waitFor(() => expect(session.state).toBe('IN_MEETING'));
    await writeFile(segmentPath(session.dir, 0), wavBytes(2));
    await writeFile(segmentPath(session.dir, 1), wavBytes(1));

    const view = await json<SessionView>('/sessions/sess_001');
    expect(view.body.segments).toEqual([
      { index: 0, seconds: 2, bytes: 64_044, ready: true },
      { index: 1, seconds: 1, bytes: 32_044, ready: false },
    ]);

    const audio = await call('/sessions/sess_001/segments/0');
    expect(audio.status).toBe(200);
    expect(audio.headers.get('content-type')).toBe('audio/wav');
    expect((await audio.arrayBuffer()).byteLength).toBe(64_044);

    expect((await json('/sessions/sess_001/segments/1')).body.error.code).toBe('NOT_READY');
    expect((await json('/sessions/sess_001/segments/abc')).body.error.code).toBe('INVALID_SEGMENT');
    expect((await json('/sessions/sess_001/segments/5')).status).toBe(404);

    expect(await json('/sessions/sess_001/segments/0', { method: 'DELETE' })).toEqual({ status: 200, body: { deleted: true } });
    expect((await json<SessionView>('/sessions/sess_001')).body).toMatchObject({ recorded_seconds: 3, segments: [{ index: 1 }] });
    await manager.shutdown();
  });
});

describe('leaving and removing', () => {
  it('leaves on request and answers the final view, with the last segment finished', async () => {
    const { post, manager, json } = await worker();
    await post(BODY);
    const session = manager.get('sess_001');
    await vi.waitFor(() => expect(session.state).toBe('IN_MEETING'));
    await writeFile(segmentPath(session.dir, 0), wavBytes(1));
    const answer = await json<SessionView>('/sessions/sess_001/leave', { method: 'POST' });
    expect(answer.body).toMatchObject({ state: 'LEFT', reason_code: 'LEAVE_REQUESTED', segments: [{ index: 0, ready: true }] });
  });

  it('removes a session and its files', async () => {
    const { post, json } = await worker();
    await post(BODY);
    expect(await json('/sessions/sess_001', { method: 'DELETE' })).toEqual({ status: 200, body: { removed: true } });
    expect((await json('/sessions/sess_001')).status).toBe(404);
  });
});
