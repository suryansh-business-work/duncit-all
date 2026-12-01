import { logged, operations } from '../helpers/quiet.ts';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WorkerError } from '../../src/errors.ts';
import { RenderManager, renderSpecSchema, type RenderInfo, type RenderSpec } from '../../src/render/renderManager.ts';
import { tempDir } from '../helpers/files.ts';
import { FakeRenderer } from '../helpers/renderer.ts';
import { FakeTools } from '../helpers/tools.ts';

const ID = 'b'.repeat(24);
const OTHER = 'e'.repeat(24);
const HOUR = 60 * 60 * 1000;

const specOf = (changes: Partial<RenderSpec> = {}): RenderSpec =>
  renderSpecSchema.parse({ id: ID, props: { title: 'Launch' }, expect: { width: 1080, height: 1920, duration_ms: 4_000 }, ...changes });

let workDir: string;
let tools: FakeTools;
let renderer: FakeRenderer;
let manager: RenderManager;

const info = (id = ID): RenderInfo => manager.get(id).info;
const reaches = (phase: RenderInfo['phase'], id = ID): Promise<void> => vi.waitFor(() => expect(info(id).phase).toBe(phase));

beforeEach(async () => {
  workDir = await tempDir();
  tools = new FakeTools();
  renderer = new FakeRenderer();
  manager = new RenderManager(renderer, tools, workDir);
});

describe('a render', () => {
  it('is rendered, measured, summed and given a poster', async () => {
    expect(manager.start(specOf({ crf: 23 }))).toMatchObject({ id: ID, phase: 'PREPARING', progress: 0, facts: null });
    expect(manager.busy).toBe(true);
    await reaches('RENDERING');
    const input = renderer.latest;
    expect(input).toMatchObject({ props: { title: 'Launch' }, crf: 23, out: path.join(workDir, 'renders', ID, 'raw.mp4') });
    renderer.finish();
    await reaches('READY');
    expect(info()).toEqual({ id: ID, phase: 'READY', progress: 100, code: '', message: '', facts: tools.facts, checksum: 'c0ffee' });
    expect(manager.busy).toBe(false);
    expect(await readFile(manager.get(ID).file, 'utf8')).toBe('raw video');
    expect(tools.still).toHaveBeenCalledExactlyOnceWith(manager.get(ID).file, 1_500, manager.get(ID).poster, 1280);
    expect(operations()).toContain('render.ready');
  });

  it('counts up to 88 % while it renders, and never down', async () => {
    manager.start(specOf());
    await reaches('RENDERING');
    expect(info().progress).toBe(1);
    renderer.latest.onProgress(0.5);
    expect(info().progress).toBe(44);
    renderer.latest.onProgress(0.25);
    expect(info().progress).toBe(44);
    renderer.latest.onProgress(1);
    expect(info().progress).toBe(88);
    renderer.finish();
    await reaches('READY');
    renderer.latest.onProgress(0.1);
    expect(info().progress).toBe(100);
  });

  it('takes its poster from the middle of a video shorter than three seconds', async () => {
    tools.facts = { ...tools.facts, duration_ms: 2_600 };
    renderer.finish();
    manager.start(specOf({ expect: { width: 1080, height: 1920, duration_ms: 2_600 } }));
    await reaches('READY');
    expect(tools.still.mock.calls[0]?.[1]).toBe(1_300);
  });

  it('has its sound levelled when it has any and that was asked for', async () => {
    tools.facts = { ...tools.facts, has_audio: true };
    renderer.finish();
    manager.start(specOf());
    await reaches('READY');
    const dir = path.join(workDir, 'renders', ID);
    expect(tools.loudness).toHaveBeenCalledExactlyOnceWith(path.join(dir, 'raw.mp4'), path.join(dir, 'video.mp4'));
    expect(await readFile(manager.get(ID).file, 'utf8')).toBe('levelled');
    expect(tools.sha256).toHaveBeenCalledExactlyOnceWith(path.join(dir, 'video.mp4'));
  });

  it.each([
    ['it has no sound', false, true],
    ['nobody asked', true, false],
  ])('keeps its sound as it is when %s', async (_why, has_audio, normalize_audio) => {
    tools.facts = { ...tools.facts, has_audio };
    renderer.finish();
    manager.start(specOf({ normalize_audio }));
    await reaches('READY');
    expect(tools.loudness).not.toHaveBeenCalled();
    expect(await readFile(manager.get(ID).file, 'utf8')).toBe('raw video');
  });
});

describe('asking again', () => {
  it('is the same job while it runs and once it is ready', async () => {
    const first = manager.start(specOf());
    expect(manager.start(specOf())).toBe(first);
    renderer.finish();
    await reaches('READY');
    expect(manager.start(specOf())).toBe(first);
    expect(renderer.inputs).toHaveLength(1);
  });

  it('is a new try after it failed', async () => {
    renderer.fail(new Error('out of memory'));
    manager.start(specOf());
    await reaches('FAILED');
    renderer.reset();
    renderer.finish();
    expect(manager.start(specOf())).toMatchObject({ phase: 'PREPARING', code: '' });
    await reaches('READY');
  });

  it('is a new try after it was cancelled', async () => {
    manager.start(specOf());
    await reaches('RENDERING');
    manager.cancel(ID);
    renderer.fail(new Error('aborted'));
    renderer.reset();
    renderer.finish();
    manager.start(specOf());
    await reaches('READY');
  });
});

describe('one at a time', () => {
  it('refuses another job while one runs, and takes it afterwards', async () => {
    manager.start(specOf());
    expect(() => manager.start(specOf({ id: OTHER }))).toThrow(expect.objectContaining({ code: 'AT_CAPACITY', status: 429 }));
    renderer.finish();
    await reaches('READY');
    manager.start(specOf({ id: OTHER }));
    await reaches('READY', OTHER);
  });

  it('is free again when a job’s folder could not be made', async () => {
    await mkdir(path.join(workDir, 'renders'), { recursive: true });
    await writeFile(path.join(workDir, 'renders', ID), 'in the way');
    manager.start(specOf());
    await reaches('FAILED');
    expect(info()).toMatchObject({ code: 'RENDER_FAILED' });
    expect(manager.busy).toBe(false);
    renderer.finish();
    manager.start(specOf({ id: OTHER }));
    await reaches('READY', OTHER);
  });
});

describe('a failure', () => {
  it('is said in one line, under the code the tools gave it', async () => {
    renderer.finish();
    tools.probe.mockRejectedValueOnce(new WorkerError('INVALID_MEDIA', 'The file is not a playable video\nmore', 422));
    manager.start(specOf());
    await reaches('FAILED');
    expect(info()).toMatchObject({ code: 'INVALID_MEDIA', message: 'The file is not a playable video', checksum: '' });
    expect(logged.map((line) => JSON.parse(line) as unknown)).toContainEqual(expect.objectContaining({ operation: 'render.failed', render: ID, code: 'INVALID_MEDIA' }));
  });

  it('of the renderer itself has a code of its own', async () => {
    renderer.fail(new Error('Composition threw\n at Scene.tsx'));
    manager.start(specOf());
    await reaches('FAILED');
    expect(info()).toMatchObject({ code: 'RENDER_FAILED', message: 'Composition threw' });
  });

  it.each([
    ['another width', { width: 1078 }, 'UNEXPECTED_OUTPUT'],
    ['another height', { height: 1918 }, 'UNEXPECTED_OUTPUT'],
    ['another codec', { codec: 'vp9' }, 'UNEXPECTED_OUTPUT'],
    ['too long', { duration_ms: 5_501 }, 'UNEXPECTED_LENGTH'],
    ['too short', { duration_ms: 2_499 }, 'UNEXPECTED_LENGTH'],
  ])('is a video of %s, however well it plays', async (_what, changes, code) => {
    tools.facts = { ...tools.facts, ...changes };
    renderer.finish();
    manager.start(specOf());
    await reaches('FAILED');
    expect(info().code).toBe(code);
    expect(tools.still).not.toHaveBeenCalled();
  });

  it.each([5_500, 2_500])('is not a video of %i ms when 4000 were asked for', async (duration_ms) => {
    tools.facts = { ...tools.facts, duration_ms };
    renderer.finish();
    manager.start(specOf());
    await reaches('READY');
  });
});

describe('cancelling', () => {
  it('stops the renderer, and stays cancelled when it complains', async () => {
    manager.start(specOf());
    await reaches('RENDERING');
    const { signal } = renderer.latest;
    expect(manager.cancel(ID)).toMatchObject({ phase: 'CANCELLED' });
    expect(signal.aborted).toBe(true);
    expect(manager.busy).toBe(false);
    renderer.fail(new Error('renderMedia() got cancelled'));
    await renderer.settled();
    expect(info()).toMatchObject({ phase: 'CANCELLED', code: '', message: '' });
    expect(operations()).not.toContain('render.failed');
  });

  it('wins over a render that finishes all the same', async () => {
    manager.start(specOf());
    await reaches('RENDERING');
    manager.cancel(ID);
    renderer.finish();
    await renderer.settled();
    expect(info().phase).toBe('CANCELLED');
    expect(tools.probe).not.toHaveBeenCalled();
  });

  it('works before rendering has begun', async () => {
    manager.start(specOf());
    manager.cancel(ID);
    await vi.waitFor(() => expect(existsSync(path.join(workDir, 'renders', ID))).toBe(true));
    await renderer.settled();
    expect(renderer.inputs).toEqual([]);
    expect(info().phase).toBe('CANCELLED');
  });

  it('is refused once the job is over, or was never there', async () => {
    renderer.finish();
    manager.start(specOf());
    await reaches('READY');
    expect(() => manager.cancel(ID)).toThrow(expect.objectContaining({ code: 'NOT_RUNNING', status: 409 }));
    expect(() => manager.cancel(OTHER)).toThrow(expect.objectContaining({ code: 'NOT_FOUND', status: 404 }));
  });
});

describe('forgetting', () => {
  it('stops a job that runs, removes its files, and says nothing of how it ended', async () => {
    manager.start(specOf());
    await reaches('RENDERING');
    const { signal } = renderer.latest;
    await manager.drop(ID);
    expect(signal.aborted).toBe(true);
    expect(existsSync(path.join(workDir, 'renders', ID))).toBe(false);
    renderer.fail(new Error('cancelled'));
    await renderer.settled();
    expect(() => manager.get(ID)).toThrow(expect.objectContaining({ code: 'NOT_FOUND' }));
    expect(operations()).not.toContain('render.failed');
    await expect(manager.drop(ID)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('happens by itself an hour after a job was over, and never to one that runs', async () => {
    renderer.finish();
    manager.start(specOf());
    await reaches('READY');
    renderer.reset();
    manager.start(specOf({ id: OTHER }));
    await reaches('RENDERING', OTHER);
    await manager.sweep(1_000);
    await manager.sweep(1_000 + HOUR);
    expect(info().phase).toBe('READY');
    await manager.sweep(1_001 + HOUR);
    expect(() => manager.get(ID)).toThrow(expect.objectContaining({ code: 'NOT_FOUND' }));
    expect(info(OTHER).phase).toBe('RENDERING');
  });

  it('is timed from now when nobody says when', async () => {
    renderer.finish();
    manager.start(specOf());
    await reaches('READY');
    await manager.sweep();
    expect(manager.get(ID).finishedAt).toBeLessThanOrEqual(Date.now());
    expect(manager.get(ID).finishedAt).toBeGreaterThan(Date.now() - 10_000);
  });
});
