import { beforeEach, describe, expect, it, vi } from 'vitest';
import { browserRoutes } from '../../src/http/browserRoutes.ts';
import type { RecordingInfo } from '../../src/recording/recorder.ts';
import { serve, type TestApp } from '../helpers/server.ts';
import { guardAnswered, startManager, type TestManager } from '../helpers/sessions.ts';
import { SESSION_ID, specOf } from '../helpers/spec.ts';

const ID = 'c'.repeat(24);
const AT = `/recordings/${ID}`;
const spec = { id: ID, width: 1080, height: 1920, fps: 30, max_ms: 60_000 };

let held: TestManager;
let app: TestApp;

beforeEach(async () => {
  held = await startManager();
  app = await serve(browserRoutes(held.manager));
  await app.post('/sessions', specOf());
  await guardAnswered(held.manager.get(SESSION_ID));
  held.browsers[0]?.page.paint('frame');
});

const start = () => app.post<RecordingInfo>(`/sessions/${SESSION_ID}/recordings`, spec);
/** Something has been recorded. */
const recorded = (): Promise<void> => vi.waitFor(() => expect(held.manager.recording(ID).info().duration_ms).toBeGreaterThan(0));

describe('the recording routes', () => {
  it('record, mark, pause, resume and stop, and hand over the file and its poster', async () => {
    expect(await start()).toMatchObject({ status: 200, body: { id: ID, state: 'RECORDING', segments: 1 } });
    await recorded();
    expect((await app.json<RecordingInfo>(AT)).body.state).toBe('RECORDING');
    expect(await app.post<{ label: string; at_ms: number }>(`${AT}/markers`, { label: ' Join a pod ' })).toMatchObject({ status: 200, body: { label: 'Join a pod' } });
    expect(await app.post<RecordingInfo>(`${AT}/pause`, { reason: 'USER_PAUSED' })).toMatchObject({ status: 200, body: { state: 'PAUSED', pause_reason: 'USER_PAUSED' } });
    expect(await app.post<RecordingInfo>(`${AT}/resume`)).toMatchObject({ status: 200, body: { state: 'RECORDING', segments: 2, pause_reason: '' } });
    await vi.waitFor(() => expect(held.tools.at(1).frames.length).toBeGreaterThan(0));
    expect(await app.post<RecordingInfo>(`${AT}/stop`)).toMatchObject({ status: 200, body: { state: 'READY', duration_ms: 4_000, checksum: 'c0ffee' } });
    const file = await app.call(`${AT}/file`);
    expect(file.headers.get('content-type')).toBe('video/mp4');
    expect(await file.text()).toContain('frame');
    const poster = await app.call(`${AT}/poster`);
    expect(poster.headers.get('content-type')).toBe('image/jpeg');
    expect(await poster.text()).toBe('poster');
  });

  it('pause without a reason, as asked for', async () => {
    await start();
    expect((await app.post<RecordingInfo>(`${AT}/pause`)).body.pause_reason).toBe('REQUESTED');
  });

  it('refuse a second recording of one session, and a size a video cannot have', async () => {
    await start();
    expect(await app.post(`/sessions/${SESSION_ID}/recordings`, { ...spec, id: 'd'.repeat(24) })).toMatchObject({ status: 409, body: { error: { code: 'ALREADY_RECORDING' } } });
    expect((await app.post(`/sessions/${SESSION_ID}/recordings`, { ...spec, width: 1081 })).status).toBe(400);
  });

  it('refuse a marker without words and a resume of what is not paused', async () => {
    await start();
    expect((await app.post(`${AT}/markers`, { label: '   ' })).status).toBe(400);
    expect(await app.post(`${AT}/resume`)).toMatchObject({ status: 409, body: { error: { code: 'NOT_PAUSED' } } });
  });

  it('have no file to give while it is still recording', async () => {
    await start();
    expect((await app.json(`${AT}/file`)).status).toBe(404);
    expect((await app.json(`${AT}/poster`)).status).toBe(404);
  });

  it('drop a recording and its files', async () => {
    await start();
    await recorded();
    await app.post(`${AT}/stop`);
    expect(await app.json<unknown>(AT, { method: 'DELETE' })).toEqual({ status: 200, body: { deleted: true } });
    expect(await app.json(AT)).toMatchObject({ status: 404, body: { error: { message: 'Recording not found' } } });
  });
});
