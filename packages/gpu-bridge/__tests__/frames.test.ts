import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checkWorkflow } from '../src/allowlist.js';
import { runBridge, type Ended } from '../src/bridge.js';
import { readRequest } from '../src/call.js';
import { DuncitClient } from '../src/client.js';
import { Comfy } from '../src/comfy.js';
import { FrameSaver, frameName, framesGraph, framesRunId, type Encoder } from '../src/frames.js';
import { Probe } from '../src/hardware.js';
import { Journal } from '../src/journal.js';
import { RunFailed, runWorkflow, type RunContext } from '../src/run.js';
import { isRunId } from '../src/util.js';
import { FakeComfy, RUN, workflow } from './fakes/comfy.js';
import { DEVICE, FakeDuncit, QUICK, SECRET, toolCall } from './fakes/duncit.js';
import { until } from './fakes/server.js';

const FRAMES = framesRunId(RUN);
const NEXT = '11111111-2222-4333-8444-555555555555';
/** What Windows' Smart App Control leaves of ComfyUI's video library. */
const BLOCKED = { node_type: 'SaveVideo', exception_type: 'TypeError', exception_message: 'open() takes no keyword arguments' };

let comfy: FakeComfy;
let dir: string;
let stop: AbortController;
let logged: string[];
let encoded: { frames: string[]; fps: number }[];
let installed: boolean;
let breaks: Error | null;

/** Takes the frames it is given for a clip, as ffmpeg does, and says what they were. */
const encoder: Encoder = {
  available: () => Promise.resolve(installed),
  encode: async (from, fps, target) => {
    if (breaks) throw breaks;
    const frames = readdirSync(from).sort((a, b) => a.localeCompare(b));
    encoded.push({ frames, fps });
    const { writeFile } = await import('node:fs/promises');
    await writeFile(target, 'a clip of frames');
  },
};

beforeEach(async () => {
  comfy = await new FakeComfy().start();
  dir = mkdtempSync(path.join(os.tmpdir(), 'bridge-frames-'));
  stop = new AbortController();
  logged = [];
  encoded = [];
  installed = true;
  breaks = null;
});

afterEach(async () => {
  stop.abort();
  await comfy.stop();
  rmSync(dir, { recursive: true, force: true });
});

const request = (graph: unknown = workflow(), run = RUN) => readRequest({ run_id: run, workflow: graph, output_node: 'save', sampler_node: 'sampler', min_free_ram_mb: 0 });

function context(frames: FrameSaver, journal = new Journal()): RunContext {
  if (!journal.entry) journal.begin({ id: 'job1', request: request() });
  return {
    comfy: () => Promise.resolve(new Comfy(comfy.url)),
    clientId: 'bridge-client',
    journal,
    frames,
    onProgress: () => undefined,
    signal: stop.signal,
    freeRamMb: () => 12_000,
    timings: QUICK,
    log: (message) => logged.push(message),
  };
}

const pngs = (count: number) => Array.from({ length: count }, (_, index) => ({ filename: `ComfyUI_temp_abcde_${String(index + 1).padStart(5, '0')}_.png`, subfolder: '', type: 'temp' }));
const submitted = (count: number) => until(`submitted ${count}`, () => comfy.submits.length === count);
/** The first run of a clip fails as it is saved, after rendering for seven seconds. */
function cannotSave(run = RUN): void {
  comfy.begin(run);
  comfy.fail(run, { ...BLOCKED, timestamp: 8000 }, 1000);
}

describe('the graph up to its frames', () => {
  it('is the same graph with its frames for its output, and how fast they play', () => {
    const graph = checkWorkflow(workflow(), RUN, 'save');
    const { video: _video, save: _save, ...rest } = graph;
    expect(framesGraph(graph, 'save')).toEqual({ graph: { ...rest, save: { class_type: 'PreviewImage', inputs: { images: ['decode', 0] } } }, fps: 16 });
  });

  it('is nothing for a graph whose video is not made of frames here', () => {
    const graph = checkWorkflow(workflow(), RUN, 'save');
    expect(framesGraph({ ...graph, video: { class_type: 'VAEDecode', inputs: { images: ['decode', 0], fps: 16 } } }, 'save')).toBeNull();
    expect(framesGraph({ ...graph, video: { class_type: 'CreateVideo', inputs: { images: ['decode', 0], fps: 0 } } }, 'save')).toBeNull();
    expect(framesGraph({ ...graph, video: { class_type: 'CreateVideo', inputs: { images: 'decode', fps: 16 } } }, 'save')).toBeNull();
    expect(framesGraph(graph, 'nowhere')).toBeNull();
  });

  it('is never something the server may ask for', () => {
    const asked = { ...workflow(), save: { class_type: 'PreviewImage', inputs: { images: ['decode', 0] } } };
    expect(() => checkWorkflow(asked, RUN, 'save')).toThrow('PreviewImage');
  });

  it('is rendered under one id of its own for each clip', () => {
    expect(isRunId(FRAMES)).toBe(true);
    expect(framesRunId(RUN)).toBe(FRAMES);
    expect(new Set([RUN, FRAMES, framesRunId(NEXT)]).size).toBe(3);
  });
});

describe('a ComfyUI that renders but cannot save a video', () => {
  it('is asked for the frames instead, and the time of both counts', async () => {
    const frames = new FrameSaver(encoder);
    const work = runWorkflow(request(), context(frames));
    await submitted(1);
    cannotSave();
    await submitted(2);
    expect(comfy.submits[1]).toMatchObject({ id: FRAMES, graph: { save: { class_type: 'PreviewImage' } } });
    comfy.begin(FRAMES);
    comfy.finishFrames(FRAMES, pngs(3), 900);
    await expect(work).resolves.toEqual({ files: pngs(3), fps: 16, renderMs: 7900 });
    expect(frames.on).toBe(true);
    expect(logged.join(' ')).toContain('open() takes no keyword arguments');
  });

  it('is not asked to save a video again: the next clip goes straight to its frames', async () => {
    const frames = new FrameSaver(encoder);
    frames.on = true;
    const work = runWorkflow(request(), context(frames));
    await submitted(1);
    expect(comfy.submits[0]?.id).toBe(FRAMES);
    comfy.begin(FRAMES);
    comfy.finishFrames(FRAMES, pngs(2));
    await expect(work).resolves.toMatchObject({ fps: 16 });
  });

  it('is an error that says what to install when there is no ffmpeg', async () => {
    installed = false;
    const frames = new FrameSaver(encoder);
    const work = runWorkflow(request(), context(frames)).catch((error: unknown) => error);
    await submitted(1);
    cannotSave();
    const error = (await work) as RunFailed;
    expect(error).toBeInstanceOf(RunFailed);
    expect(error.code).toBe('SAVE_FAILED');
    expect(error.message).toContain('Install ffmpeg');
    expect(frames.on).toBe(false);
    expect(comfy.submits).toHaveLength(1);
  });

  it('is only that: a render that fails is not asked for twice', async () => {
    const work = runWorkflow(request(), context(new FrameSaver(encoder))).catch((error: unknown) => error);
    await submitted(1);
    comfy.begin(RUN);
    comfy.fail(RUN, { node_type: 'KSampler', exception_type: 'ValueError', exception_message: 'bad' });
    expect(((await work) as RunFailed).code).toBe('RENDER_FAILED');
    expect(comfy.submits).toHaveLength(1);
  });

  it('is carried on with after this program was killed while the frames were rendering', async () => {
    const file = path.join(dir, 'journal.json');
    const first = runWorkflow(request(), context(new FrameSaver(encoder), new Journal(file))).catch(() => null);
    await submitted(1);
    cannotSave();
    await submitted(2);
    comfy.begin(FRAMES);
    stop.abort();
    await first;
    stop = new AbortController();
    const again = runWorkflow(request(), context(new FrameSaver(encoder), new Journal(file)));
    comfy.finishFrames(FRAMES, pngs(1));
    await expect(again).resolves.toMatchObject({ files: pngs(1), fps: 16 });
    expect(comfy.submits).toHaveLength(2);
    expect(new Journal(file).entry).toMatchObject({ files: pngs(1), fps: 16 });
  });

  it('is not taken at its word for a file that is not one of the frames', async () => {
    const frames = new FrameSaver(encoder);
    frames.on = true;
    const work = runWorkflow(request(), context(frames)).catch((error: unknown) => error);
    await submitted(1);
    comfy.begin(FRAMES);
    comfy.finishFrames(FRAMES, [
      { filename: '../../secrets.png', subfolder: '', type: 'temp' },
      { filename: 'other.png', subfolder: 'elsewhere', type: 'temp' },
      { filename: 'kept.png', subfolder: '', type: 'output' },
    ]);
    expect(((await work) as RunFailed).code).toBe('NO_OUTPUT');
  });
});

describe('a clip of frames for the portal', () => {
  let duncit: FakeDuncit;
  let loop: Promise<Ended>;

  beforeEach(async () => {
    duncit = await new FakeDuncit().start();
  });

  afterEach(async () => {
    stop.abort();
    await loop;
    await duncit.stop();
  });

  function start(): void {
    const log = (message: string) => {
      logged.push(message);
    };
    loop = runBridge({
      client: new DuncitClient({ server: duncit.url, device_id: DEVICE, secret: SECRET }, log, QUICK.backoff),
      probe: new Probe({ addresses: [comfy.url], log, smi: () => Promise.resolve('NVIDIA GeForce RTX 5060 Ti, 16311, 13806, 610.88\n') }),
      identity: { client_id: 'bridge-client' },
      journal: Journal.in(dir),
      dir,
      stop: stop.signal,
      timings: QUICK,
      log,
      freeRamMb: () => 12_000,
      frames: new FrameSaver(encoder),
    });
  }

  it('is made of every frame in order, sent and completed, and nothing is left behind', async () => {
    duncit.waiting = [toolCall('job1', RUN)];
    start();
    await submitted(1);
    cannotSave();
    await submitted(2);
    comfy.begin(FRAMES);
    comfy.finishFrames(FRAMES, pngs(12));
    await until('completed', () => duncit.completed.length === 1);
    expect(encoded).toEqual([{ frames: Array.from({ length: 12 }, (_, index) => frameName(index)), fps: 16 }]);
    expect(duncit.clips.get('u1')?.toString()).toBe('a clip of frames');
    // The clip file is removed once the server has it, a moment after the fake records it.
    await until('clip removed', () => readdirSync(path.join(dir, 'clips')).length === 0);
    expect(duncit.failed).toEqual([]);

    // The next clip is not tried as a video first.
    duncit.waiting = [toolCall('job2', NEXT)];
    await submitted(3);
    expect(comfy.submits[2]?.id).toBe(framesRunId(NEXT));
    comfy.begin(framesRunId(NEXT));
    comfy.finishFrames(framesRunId(NEXT), pngs(1));
    await until('completed again', () => duncit.completed.length === 2);
  });

  it('fails with ffmpeg’s reason when ffmpeg cannot make it', async () => {
    breaks = new Error('Unknown encoder libx264');
    duncit.waiting = [toolCall('job1', RUN)];
    start();
    await submitted(1);
    cannotSave();
    await submitted(2);
    comfy.begin(FRAMES);
    comfy.finishFrames(FRAMES, pngs(2));
    await until('failed', () => duncit.failed.length === 1);
    expect(duncit.failed[0]?.body).toMatchObject({ code: 'SAVE_FAILED' });
    expect(String(duncit.failed[0]?.body.message)).toContain('Unknown encoder libx264');
    // The journal is cleared once the server has the failure, a moment after the fake records it.
    await until('journal cleared', () => !existsSync(path.join(dir, 'journal.json')));
  });

  it('fails when a frame is gone from ComfyUI, without an encoder being asked', async () => {
    duncit.waiting = [toolCall('job1', RUN)];
    start();
    await submitted(1);
    cannotSave();
    await submitted(2);
    comfy.begin(FRAMES);
    comfy.missing.add('ComfyUI_temp_abcde_00002_.png');
    comfy.finishFrames(FRAMES, pngs(3));
    await until('failed', () => duncit.failed.length === 1);
    expect(duncit.failed[0]?.body).toMatchObject({ code: 'NO_OUTPUT' });
    expect(encoded).toEqual([]);
  });

  it('does not remove the folder of frames while one of them is still being written', async () => {
    duncit.waiting = [toolCall('job1', RUN)];
    start();
    await submitted(1);
    cannotSave();
    await submitted(2);
    comfy.begin(FRAMES);
    comfy.slow.add('ComfyUI_temp_abcde_00001_.png').add('ComfyUI_temp_abcde_00003_.png');
    comfy.missing.add('ComfyUI_temp_abcde_00002_.png');
    comfy.finishFrames(FRAMES, pngs(3));
    await until('failed', () => duncit.failed.length === 1);
    expect(comfy.sentSlowly).toHaveLength(2);
    expect(duncit.failed[0]?.body).toMatchObject({ code: 'NO_OUTPUT' });
    expect(readdirSync(path.join(dir, 'clips'))).toEqual([]);
  });

  it('is stopped in ComfyUI when it is cancelled, whichever run it is at', async () => {
    duncit.waiting = [toolCall('job1', RUN)];
    start();
    await submitted(1);
    cannotSave();
    await submitted(2);
    comfy.begin(FRAMES);
    duncit.cancelled.add('job1');
    await until('told', () => duncit.failed.length === 1);
    expect(duncit.failed[0]?.body).toMatchObject({ code: 'CANCELLED' });
    expect(comfy.interrupts).toContain(FRAMES);
    expect(comfy.running).toEqual([]);
  });
});
