import '../helpers/quiet.ts';
import { writeFile } from 'node:fs/promises';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderRoutes } from '../../src/http/renderRoutes.ts';
import { RenderManager, type RenderInfo, type VideoRenderer } from '../../src/render/renderManager.ts';
import { tempDir } from '../helpers/files.ts';
import { serve, type TestApp } from '../helpers/server.ts';
import { FakeTools } from '../helpers/tools.ts';

const ID = 'b'.repeat(24);
const spec = { id: ID, props: { title: 'Launch' }, expect: { width: 1080, height: 1920, duration_ms: 4_000 } };

type RenderInput = Parameters<VideoRenderer['render']>[0];

let app: TestApp;
let release: () => void;
let given: RenderInput[];

beforeEach(async () => {
  given = [];
  const gate = Promise.withResolvers<void>();
  release = gate.resolve;
  const renderer: VideoRenderer = {
    render: async (input) => {
      given.push(input);
      await gate.promise;
      await writeFile(input.out, 'raw video');
    },
  };
  app = await serve(renderRoutes(new RenderManager(renderer, new FakeTools(), await tempDir())));
});

const info = async (): Promise<RenderInfo> => (await app.json<RenderInfo>(`/renders/${ID}`)).body;

describe('the render routes', () => {
  it('take a job, follow it, and hand over its file and poster', async () => {
    expect(await app.post<RenderInfo>('/renders', spec)).toMatchObject({ status: 200, body: { id: ID, phase: 'PREPARING' } });
    await vi.waitFor(async () => expect((await info()).phase).toBe('RENDERING'));
    expect(given[0]).toMatchObject({ props: { title: 'Launch' }, crf: 19 });
    release();
    await vi.waitFor(async () => expect(await info()).toMatchObject({ phase: 'READY', progress: 100, checksum: 'c0ffee' }));
    const file = await app.call(`/renders/${ID}/file`);
    expect(file.headers.get('content-type')).toBe('video/mp4');
    expect(await file.text()).toBe('raw video');
    const poster = await app.call(`/renders/${ID}/poster`);
    expect(poster.headers.get('content-type')).toBe('image/jpeg');
    expect(await poster.text()).toBe('poster');
  });

  it('cancel a job that runs, and refuse to cancel it again', async () => {
    await app.post('/renders', spec);
    await vi.waitFor(() => expect(given).toHaveLength(1));
    expect(await app.post<RenderInfo>(`/renders/${ID}/cancel`)).toMatchObject({ status: 200, body: { phase: 'CANCELLED' } });
    expect(await app.post(`/renders/${ID}/cancel`)).toMatchObject({ status: 409, body: { error: { code: 'NOT_RUNNING' } } });
  });

  it('forget a job and its files', async () => {
    await app.post('/renders', spec);
    expect(await app.json<unknown>(`/renders/${ID}`, { method: 'DELETE' })).toEqual({ status: 200, body: { deleted: true } });
    expect(await app.json(`/renders/${ID}`)).toMatchObject({ status: 404, body: { error: { code: 'NOT_FOUND', message: 'Render not found' } } });
    expect((await app.json(`/renders/${ID}/file`)).status).toBe(404);
  });

  it.each([
    ['an id that could be a path', { ...spec, id: '../../x' }],
    ['no expected size', { id: ID, props: {} }],
    ['a length of nothing', { ...spec, expect: { ...spec.expect, duration_ms: 0 } }],
    ['a quality outside what is offered', { ...spec, crf: 40 }],
  ])('refuse %s', async (_what, body) => {
    expect(await app.post('/renders', body)).toMatchObject({ status: 400, body: { error: { code: 'INVALID_REQUEST' } } });
    expect(given).toEqual([]);
  });
});
